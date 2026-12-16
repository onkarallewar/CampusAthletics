
import os
import json
import asyncio
import urllib.request
import urllib.error

from mcp import ClientSession
from mcp.client.streamable_http import streamablehttp_client


_DEFAULT_MCP_URL = (
    os.getenv("MCP_URL")
    or f"http://127.0.0.1:{os.getenv('PORT', '8000')}/mcp/mcp"
)
MCP_URL = _DEFAULT_MCP_URL


def resolve_mcp_url() -> str:
    """Resolve the Streamable HTTP MCP URL dynamically from runtime env vars."""
    if MCP_URL != _DEFAULT_MCP_URL:
        return MCP_URL
    return (
        os.getenv("MCP_URL")
        or f"http://127.0.0.1:{os.getenv('PORT', '8000')}/mcp/mcp"
    )
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")

GEMINI_URL = (
    f"https://generativelanguage.googleapis.com/v1beta/"
    f"models/{GEMINI_MODEL}:generateContent"
)

# Booking is deliberately excluded until frontend confirmation
# is implemented.

ALLOWED_TOOLS = {
    "get_athlete_compliance",
    "assess_athlete_compliance",
    "get_team_schedule",
    "get_upcoming_games",
    "get_athlete_schedule",
    "check_schedule_conflicts",
}



def gemini_request(payload: dict) -> dict:
    """Send a request to the Gemini REST API."""

    api_key = os.getenv("GEMINI_API_KEY")

    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured.")

    request = urllib.request.Request(
        GEMINI_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            return json.loads(response.read().decode("utf-8"))

    except urllib.error.HTTPError as exc:
        error_body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(
            f"Gemini API returned HTTP {exc.code}: {error_body[:500]}"
        ) from None

    except urllib.error.URLError as exc:
        raise RuntimeError(
            f"Could not reach Gemini API: {exc.reason}"
        ) from None


_DEFAULT_GEMINI_REQUEST = gemini_request


def _unwrap_exception(exc: BaseException) -> BaseException:
    while isinstance(exc, BaseExceptionGroup) and exc.exceptions:
        exc = exc.exceptions[0]
    return exc


def get_gemini_tools(mcp_tools) -> list:
    """Convert MCP tool definitions into Gemini declarations."""

    declarations = []

    for tool in mcp_tools:
        if tool.name not in ALLOWED_TOOLS:
            continue

        schema = tool.inputSchema or {
            "type": "object",
            "properties": {},
        }

        declarations.append({
            "name": tool.name,
            "description": tool.description or tool.name,
            "parameters": schema,
        })

    return [{"functionDeclarations": declarations}]


def extract_tool_result(result) -> dict:
    """Convert MCP results into JSON-compatible data."""

    structured = getattr(result, "structuredContent", None)

    if structured is not None:
        return structured

    output = []

    for item in result.content:
        if hasattr(item, "text"):
            try:
                output.append(json.loads(item.text))
            except (json.JSONDecodeError, TypeError):
                output.append(item.text)

    return {
        "is_error": result.isError,
        "content": output,
    }


async def run_gemini_mcp_agent(message: str) -> dict:
    """
    Gemini chooses a tool.
    MCP executes the selected tool.
    Gemini receives the result and generates an answer.
    """

    if not message or not message.strip():
        raise ValueError("Message cannot be empty.")

    if gemini_request is _DEFAULT_GEMINI_REQUEST and not os.getenv("GEMINI_API_KEY"):
        raise RuntimeError("GEMINI_API_KEY is not configured.")

    try:
        async with streamablehttp_client(resolve_mcp_url()) as (
            read_stream,
            write_stream,
            _,
        ):
            async with ClientSession(
                read_stream,
                write_stream
            ) as session:

                await session.initialize()

                # Discover tools dynamically from the MCP server.
                available = await session.list_tools()

                tools = get_gemini_tools(available.tools)

                if not tools[0]["functionDeclarations"]:
                    raise RuntimeError("No permitted MCP tools discovered.")

                contents = [
                    {
                        "role": "user",
                        "parts": [{"text": message.strip()}],
                    }
                ]

                system_instruction = {
                    "parts": [{
                        "text": (
                            "You are the AI assistant for a collegiate "
                            "athletics operations platform. "
                            "Use MCP tools when actual application data "
                            "is needed. Never invent athlete records, "
                            "schedules, game availability or prices. "
                            "Clearly distinguish demo data from official "
                            "compliance decisions. The configured weekly "
                            "threshold is a demonstration value, not an "
                            "official NCAA ruling. "
                            "Never claim that a booking has been made. "
                            "The booking tool is not available for execution."
                        )
                    }]
                }

                executed_tools = []
                tool_calls = []
                rejected_candidates = []

                # Limit tool-calling iterations to prevent infinite loops.
                for _ in range(5):

                    payload = {
                        "systemInstruction": system_instruction,
                        "contents": contents,
                        "tools": tools,
                        "toolConfig": {
                            "functionCallingConfig": {
                                "mode": "AUTO"
                            }
                        },
                        "generationConfig": {
                            "temperature": 0.2,
                            "maxOutputTokens": 1024,
                        },
                    }

                    response = await asyncio.to_thread(
                        gemini_request,
                        payload
                    )

                    candidates = response.get("candidates", [])

                    if not candidates:
                        raise RuntimeError(
                            "Gemini returned no response candidates."
                        )

                    model_content = candidates[0].get("content", {})
                    parts = model_content.get("parts", [])

                    # Preserve the complete model response in conversation.
                    contents.append(model_content)

                    function_calls = [
                        part["functionCall"]
                        for part in parts
                        if "functionCall" in part
                    ]

                    if not function_calls:
                        answer = "\n".join(
                            part["text"]
                            for part in parts
                            if "text" in part
                        )

                        return {
                            "answer": answer,
                            "model": GEMINI_MODEL,
                            "provider": "gemini",
                            "tools_executed": executed_tools,
                            "tool_calls": tool_calls,
                            "rejected_candidates": rejected_candidates,
                        }

                    function_responses = []

                    for call in function_calls:
                        name = call.get("name")
                        arguments = call.get("args", {})

                        if name not in ALLOWED_TOOLS:
                            tool_result = {
                                "error": "This tool is not permitted."
                            }
                            tool_calls.append({
                                "tool": name,
                                "arguments": arguments,
                                "status": "blocked",
                            })
                            rejected_candidates.append({
                                "tool": name,
                                "arguments": arguments,
                                "reason": (
                                    "Blocked by MCP tool allowlist "
                                    "(mutating tools require explicit UI confirmation)."
                                ),
                            })

                        else:
                            result = await session.call_tool(
                                name,
                                arguments=arguments,
                            )

                            tool_result = extract_tool_result(result)

                            executed_tools.append(name)
                            tool_calls.append({
                                "tool": name,
                                "arguments": arguments,
                                "status": "ok",
                            })

                        function_responses.append({
                            "functionResponse": {
                                "name": name,
                                "response": tool_result,
                            }
                        })

                    contents.append({
                        "role": "user",
                        "parts": function_responses,
                    })

                raise RuntimeError(
                    "Maximum tool-calling iterations reached."
                )

    except BaseExceptionGroup as exc_group:
        root = _unwrap_exception(exc_group)
        if isinstance(root, Exception):
            raise root from None
        raise RuntimeError(f"MCP agent error: {type(root).__name__}") from None


async def main():
    """Local integration test."""

    result = await run_gemini_mcp_agent(
        "Check the compliance status of Marcus Vance using athlete ID ath-1. Tell me the recorded weekly hours, remaining hours under the configured demo threshold, and whether Director review is required."
    )

    print("\nGEMINI RESPONSE:")
    print(result["answer"])

    print("\nTOOLS EXECUTED:")
    print(result["tools_executed"])


if __name__ == "__main__":
    asyncio.run(main())
