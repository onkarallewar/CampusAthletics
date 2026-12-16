
import os

from mcp.server.fastmcp import FastMCP
from mcp.server.transport_security import TransportSecuritySettings

import main


PORT = os.getenv("PORT", "8000")
RENDER_EXTERNAL_HOSTNAME = os.getenv("RENDER_EXTERNAL_HOSTNAME", "").strip()

DEFAULT_ALLOWED_HOSTS = [
    "collegiate-athletics-superapp-mvp.onrender.com",
    "localhost",
    "127.0.0.1",
    "0.0.0.0",
    "localhost:8000",
    "127.0.0.1:8000",
    f"127.0.0.1:{PORT}",
    f"localhost:{PORT}",
    f"0.0.0.0:{PORT}",
]

allowed_hosts = list(
    dict.fromkeys(
        DEFAULT_ALLOWED_HOSTS
        + ([RENDER_EXTERNAL_HOSTNAME] if RENDER_EXTERNAL_HOSTNAME else [])
        + main._parse_csv_env("MCP_ALLOWED_HOSTS")
    )
)

# Initialize the MCP server with transport security
mcp = FastMCP(
    "Collegiate Athletics Super App",
    transport_security=TransportSecuritySettings(
        allowed_hosts=allowed_hosts,
        allowed_origins=main.CORS_ORIGINS,
    ),
)


# ============================================================
# TOOL 1 — GET ATHLETE COMPLIANCE
# ============================================================

@mcp.tool()
def get_athlete_compliance(athlete_id: str) -> dict:
    """Retrieve an athlete's compliance hours and current review status."""

    athlete = next(
        (a for a in main.athletes if a["id"] == athlete_id),
        None,
    )

    if athlete is None:
        return {"error": "Athlete not found"}

    return {
        "athlete": athlete,
        "configured_weekly_threshold": main.CARA_WEEKLY_LIMIT,
        "remaining_demo_hours": max(
            0,
            main.CARA_WEEKLY_LIMIT - athlete["cara_hours"],
        ),
        "human_review_required": (
            athlete["status"] == "HITL Pending"
        ),
    }


# ============================================================
# TOOL 2 — RUN COMPLIANCE ASSESSMENT
# ============================================================

@mcp.tool()
def assess_athlete_compliance(athlete_id: str) -> dict:
    """Run the compliance assessment using Gemini or deterministic fallback."""

    try:
        result = main.assess_compliance(
            main.ComplianceQuery(athlete_id=athlete_id)
        )

        return result

    except Exception as exc:
        return {
            "error": f"Compliance assessment failed: {type(exc).__name__}"
        }


# ============================================================
# TOOL 3 — GET TEAM SCHEDULE
# ============================================================

@mcp.tool()
def get_team_schedule() -> dict:
    """Retrieve the current team schedule."""

    return {
        "schedule": main.schedule
    }


# ============================================================
# TOOL 4 — GET UPCOMING GAMES
# ============================================================

@mcp.tool()
def get_upcoming_games() -> dict:
    """Retrieve upcoming games and their demo ticket availability."""

    return {
        "games": main.games
    }


# ============================================================
# TOOL 5 — DEMO TICKET BOOKING
# ============================================================

@mcp.tool()
def book_demo_ticket(game_id: str) -> dict:
    """Record a demo ticket reservation. No payment or real ticket is issued."""

    try:
        return main.book_ticket(game_id)

    except Exception as exc:
        return {
            "error": f"Demo booking failed: {type(exc).__name__}"
        }


# ============================================================
# AGENT A2 — AI SCHEDULE ASSISTANT MCP TOOLS
# ============================================================

import schedule_agent


@mcp.tool()
def get_athlete_schedule(athlete_id: str) -> dict:
    """Retrieve team events and commitments relevant to an athlete."""
    try:
        result = schedule_agent.get_schedule()

        athlete = next(
            (a for a in main.athletes if a["id"] == athlete_id),
            None,
        )

        if athlete is None:
            return {"error": "Athlete not found"}

        relevant = [
            item for item in result["schedule"]
            if item.get("athlete_id") in (None, athlete_id)
        ]

        return {
            "athlete": athlete["name"],
            "schedule": relevant,
            "demo_date": result["demo_date"],
        }

    except Exception as exc:
        return {
            "error": f"Schedule retrieval failed: {type(exc).__name__}"
        }


@mcp.tool()
def check_schedule_conflicts(
    athlete_id: str,
    title: str,
    event_type: str,
    date: str,
    start_time: str,
    end_time: str,
    location: str = "Campus",
) -> dict:
    """
    Analyze an athlete commitment, detect schedule conflicts,
    and return Gemini or fallback alternatives for user review.
    Does not approve or add the commitment.
    """
    try:
        request = schedule_agent.ScheduleRequest(
            athlete_id=athlete_id,
            title=title,
            event_type=event_type,
            date=date,
            start_time=start_time,
            end_time=end_time,
            location=location,
        )

        return schedule_agent.analyze_schedule(request)

    except Exception as exc:
        return {
            "error": f"Schedule analysis failed: {type(exc).__name__}",
            "detail": str(exc)[:300],
        }
