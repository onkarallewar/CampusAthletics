
from __future__ import annotations

import copy
import json
import logging
import os
import sqlite3
import urllib.error
import urllib.request
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field


# ============================================================
# CONFIGURATION
# ============================================================

APP_DIR = Path(__file__).resolve().parent
DB_PATH = Path(os.getenv("ATHLETICS_DB_PATH", APP_DIR / "athletics_demo.db"))
logger = logging.getLogger("athletics.api")

# Configurable demonstration threshold.
# This is not a substitute for verifying current NCAA rules.
CARA_WEEKLY_LIMIT = 20


# ============================================================
# INITIAL DEMO DATA
# ============================================================

INITIAL_ATHLETES = [
    {
        "id": "ath-1",
        "name": "Marcus Vance",
        "sport": "Men's Basketball",
        "gpa": 3.4,
        "cara_hours": 18,
        "status": "Eligible",
        "nil_active": True,
        "ai_alert": None,
    },
    {
        "id": "ath-2",
        "name": "Elena Rostova",
        "sport": "Women's Soccer",
        "gpa": 3.8,
        "cara_hours": 16,
        "status": "Eligible",
        "nil_active": True,
        "ai_alert": None,
    },
    {
        "id": "ath-3",
        "name": "Devon Brooks",
        "sport": "Football",
        "gpa": 2.1,
        "cara_hours": 19,
        "status": "Eligible",
        "nil_active": True,
        "ai_alert": None,
    },
]

INITIAL_SCHEDULE = [
    {
        "id": "sch-1",
        "time": "06:30 AM",
        "title": "Strength & Conditioning",
        "location": "Varsity Weight Room",
        "type": "Training",
    },
    {
        "id": "sch-2",
        "time": "10:00 AM",
        "title": "Sports Analytics 201 (Protected Class)",
        "location": "Academic Hall B",
        "type": "Academic",
    },
    {
        "id": "sch-3",
        "time": "03:30 PM",
        "title": "Team Film Review & Court Practice",
        "location": "Main Arena",
        "type": "Practice",
    },
    {
        "id": "sch-4",
        "time": "06:00 PM",
        "title": "Charter Flight Check-in (Away Game)",
        "location": "Team Lounge",
        "type": "Travel",
    },
]

INITIAL_GAMES = [
    {
        "id": "game-1",
        "matchup": "State Wildcats vs. Rival Tigers",
        "sport": "Men's Basketball",
        "date": "Sat, 7:00 PM",
        "venue": "Memorial Arena",
        "total_seats": 100,
        "seats_left": 24,
        "base_price": 45,
        "current_price": 45,
        "floor_price": 30,
        "ceiling_price": 95,
    },
    {
        "id": "game-2",
        "matchup": "State Wildcats vs. Metro Hawks",
        "sport": "Women's Soccer",
        "date": "Sun, 4:00 PM",
        "venue": "Campus Pitch",
        "total_seats": 100,
        "seats_left": 65,
        "base_price": 20,
        "current_price": 20,
        "floor_price": 15,
        "ceiling_price": 50,
    },
]


# ============================================================
# DATABASE AND STATE MANAGEMENT
# ============================================================

def now_text() -> str:
    return datetime.now().astimezone().strftime("%H:%M:%S")


def connect_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def default_state():
    return {
        "athletes": copy.deepcopy(INITIAL_ATHLETES),
        "schedule": copy.deepcopy(INITIAL_SCHEDULE),
        "games": copy.deepcopy(INITIAL_GAMES),
        "agent_logs": [
            {
                "time": now_text(),
                "agent": "A1 Compliance Sentinel",
                "action": "Compliance demo initialized. Data is stored locally in SQLite.",
            }
        ],
    }


def init_db():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)

    with connect_db() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS app_state (
                id INTEGER PRIMARY KEY CHECK (id=1),
                payload TEXT NOT NULL
            )
            """
        )

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS audit_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at TEXT NOT NULL,
                actor TEXT NOT NULL,
                action TEXT NOT NULL,
                details TEXT NOT NULL
            )
            """
        )

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS proposals (
                id TEXT PRIMARY KEY,
                agent TEXT NOT NULL,
                kind TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL,
                payload TEXT NOT NULL
            )
            """
        )

        row = conn.execute(
            "SELECT payload FROM app_state WHERE id=1"
        ).fetchone()

        if row is None:
            conn.execute(
                "INSERT INTO app_state (id, payload) VALUES (1, ?)",
                (json.dumps(default_state()),),
            )


def load_state():
    init_db()

    with connect_db() as conn:
        row = conn.execute(
            "SELECT payload FROM app_state WHERE id=1"
        ).fetchone()

        return json.loads(row["payload"])


def save_state():
    with connect_db() as conn:
        conn.execute(
            """
            INSERT INTO app_state (id, payload)
            VALUES (1, ?)
            ON CONFLICT(id)
            DO UPDATE SET payload=excluded.payload
            """,
            (json.dumps(state),),
        )


def audit(actor: str, action: str, details: dict):
    with connect_db() as conn:
        conn.execute(
            """
            INSERT INTO audit_log(created_at, actor, action, details)
            VALUES (?, ?, ?, ?)
            """,
            (
                datetime.now(timezone.utc).isoformat(),
                actor,
                action,
                json.dumps(details),
            ),
        )


def save_proposal(
    proposal_id: str,
    agent: str,
    kind: str,
    payload: dict,
    status: str = "pending",
) -> dict:
    created_at = datetime.now(timezone.utc).isoformat()
    with connect_db() as conn:
        conn.execute(
            """
            INSERT INTO proposals (id, agent, kind, status, created_at, payload)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                proposal_id,
                agent,
                kind,
                status,
                created_at,
                json.dumps(payload),
            ),
        )
    return {
        "id": proposal_id,
        "agent": agent,
        "kind": kind,
        "status": status,
        "created_at": created_at,
        "payload": payload,
    }


def get_proposal(proposal_id: str) -> dict | None:
    with connect_db() as conn:
        row = conn.execute(
            """
            SELECT id, agent, kind, status, created_at, payload
            FROM proposals
            WHERE id = ?
            """,
            (proposal_id,),
        ).fetchone()
    if row is None:
        return None
    record = dict(row)
    record["payload"] = json.loads(record["payload"])
    return record


def list_proposals(
    kind: str | None = None,
    status: str = "pending",
) -> list[dict]:
    query = (
        "SELECT id, agent, kind, status, created_at, payload "
        "FROM proposals WHERE status = ?"
    )
    params: list[str] = [status]
    if kind is not None:
        query += " AND kind = ?"
        params.append(kind)
    query += " ORDER BY created_at DESC"

    with connect_db() as conn:
        rows = conn.execute(query, params).fetchall()

    results = []
    for row in rows:
        record = dict(row)
        record["payload"] = json.loads(record["payload"])
        results.append(record)
    return results


def update_proposal_status(proposal_id: str, status: str) -> None:
    with connect_db() as conn:
        conn.execute(
            "UPDATE proposals SET status = ? WHERE id = ?",
            (status, proposal_id),
        )


def supersede_pending_proposals(
    kind: str,
    match_key: str,
    match_value: str,
) -> None:
    for record in list_proposals(kind=kind, status="pending"):
        if record["payload"].get(match_key) == match_value:
            update_proposal_status(record["id"], "superseded")


def clear_proposals() -> None:
    with connect_db() as conn:
        conn.execute("DELETE FROM proposals")


state = load_state()

athletes = state["athletes"]
schedule = state["schedule"]
games = state["games"]
agent_logs = state["agent_logs"]


def log_agent(agent_name: str, message: str):
    agent_logs.insert(
        0,
        {
            "time": now_text(),
            "agent": agent_name,
            "action": message,
        },
    )

    del agent_logs[50:]
    save_state()


def sync_state():
    state.update(
        {
            "athletes": athletes,
            "schedule": schedule,
            "games": games,
            "agent_logs": agent_logs,
        }
    )

    save_state()


# ============================================================
# MCP SERVER LIFECYCLE
# ============================================================

@asynccontextmanager
async def app_lifespan(app: FastAPI):
    # Import here to avoid a circular import during module loading.
    from mcp_server import mcp

    # Start the MCP session manager for the HTTP transport.
    async with mcp.session_manager.run():
        yield


# ============================================================
# FASTAPI APPLICATION
# ============================================================

app = FastAPI(
    title="Collegiate Athletics Super App MVP",
    version="1.2.0",
    lifespan=app_lifespan,
)


def _parse_csv_env(name: str) -> list[str]:
    return [item.strip() for item in os.getenv(name, "").split(",") if item.strip()]


DEFAULT_CORS_ORIGINS = [
    "https://collegiate-athletics-frontend.onrender.com",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]
CORS_ORIGINS = list(
    dict.fromkeys(DEFAULT_CORS_ORIGINS + _parse_csv_env("CORS_ORIGINS"))
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)



# ============================================================
# REQUEST MODELS
# ============================================================

class HoursUpdate(BaseModel):
    extra_hours: int = Field(
        ge=1,
        le=12,
        description="Additional demo hours to record",
    )


class HitlDecision(BaseModel):
    decision: Literal["approve", "block"]


class ComplianceQuery(BaseModel):
    athlete_id: str


class PricingApprovalRequest(BaseModel):
    proposal_id: str
    decision: Literal["approve", "reject"]


# ============================================================
# HEALTH AND DASHBOARD ENDPOINTS
# ============================================================

@app.get("/")
def health_check():
    return {
        "status": "online",
        "app": "Collegiate Athletics Super App MVP",
        "storage": "sqlite",
        "gemini_configured": bool(os.getenv("GEMINI_API_KEY")),
    }


@app.get("/api/health")
def api_health():
    return {
        "status": "ok",
        "storage": "sqlite",
        "gemini_configured": bool(os.getenv("GEMINI_API_KEY")),
    }


@app.get("/api/dashboard")
@app.get("/dashboard")
def get_dashboard():
    return {
        "athletes": athletes,
        "schedule": schedule,
        "games": games,
        "agent_logs": agent_logs[:10],
        "compliance_limit": CARA_WEEKLY_LIMIT,
    }


@app.get("/api/audit")
def get_audit():
    with connect_db() as conn:
        rows = conn.execute(
            """
            SELECT id, created_at, actor, action, details
            FROM audit_log
            ORDER BY id DESC
            LIMIT 50
            """
        ).fetchall()

    return [dict(row) for row in rows]


@app.get("/api/approvals")
def get_pending_approvals():
    approvals = []

    for athlete in athletes:
        if athlete.get("status") == "HITL Pending":
            approvals.append(
                {
                    "id": f"a1-{athlete['id']}",
                    "agent": "A1",
                    "agent_name": "A1 Compliance Sentinel",
                    "kind": "compliance_waiver",
                    "status": "pending",
                    "title": f"Weekly practice review: {athlete['name']}",
                    "summary": (
                        f"{athlete['cara_hours']}/{CARA_WEEKLY_LIMIT}h logged "
                        "-> Director approval or cap required"
                    ),
                    "target_id": athlete["id"],
                    "approve_endpoint": f"/api/athletes/{athlete['id']}/hitl",
                    "details": {
                        "athlete": athlete,
                        "compliance_limit": CARA_WEEKLY_LIMIT,
                    },
                    "created_at": None,
                }
            )

    for record in list_proposals(kind="schedule", status="pending"):
        req = record["payload"].get("request", {})
        athlete_name = record["payload"].get("athlete_name", "Athlete")
        alternatives = record["payload"].get("alternatives", [])
        approvals.append(
            {
                "id": record["id"],
                "agent": "A2",
                "agent_name": "A2 AI Schedule Assistant",
                "kind": "schedule_change",
                "status": record["status"],
                "title": f"{req.get('title', 'Schedule commitment')} ({athlete_name})",
                "summary": (
                    f"{len(record['payload'].get('conflicts', []))} conflict(s) detected "
                    f"-> {len(alternatives)} validated option(s) awaiting approval"
                ),
                "target_id": record["payload"].get("athlete_id"),
                "approve_endpoint": "/api/schedule/approve",
                "details": record["payload"],
                "created_at": record["created_at"],
            }
        )

    for record in list_proposals(kind="pricing", status="pending"):
        details = record["payload"]
        approvals.append(
            {
                "id": record["id"],
                "agent": "A7",
                "agent_name": "A7 Dynamic Yield Agent",
                "kind": "ticket_reprice",
                "status": record["status"],
                "title": f"Ticket price change: {details.get('matchup', details.get('game_id'))}",
                "summary": (
                    f"${details.get('current_price')} -> ${details.get('proposed_price')} "
                    f"({details.get('rationale', '')})"
                ),
                "target_id": details.get("game_id"),
                "approve_endpoint": f"/api/games/{details.get('game_id')}/reprice/approve",
                "details": details,
                "created_at": record["created_at"],
            }
        )

    counts = {
        "A1": sum(1 for item in approvals if item["agent"] == "A1"),
        "A2": sum(1 for item in approvals if item["agent"] == "A2"),
        "A7": sum(1 for item in approvals if item["agent"] == "A7"),
    }

    return {
        "count": len(approvals),
        "counts": counts,
        "approvals": approvals,
    }


# ============================================================
# RESET DEMO
# ============================================================

@app.post("/api/reset")
@app.post("/reset")
def reset_demo():
    global athletes, schedule, games, agent_logs, state

    fresh = default_state()

    athletes = fresh["athletes"]
    schedule = fresh["schedule"]
    games = fresh["games"]
    agent_logs = fresh["agent_logs"]
    state = fresh

    sync_state()
    clear_proposals()

    audit(
        "demo",
        "reset",
        {"message": "Demo data reset to baseline"},
    )

    return {
        "status": "success",
        "message": "Demo reset complete",
        "data": state,
    }


# ============================================================
# A1 — COMPLIANCE SENTINEL
# ============================================================

@app.post("/api/athletes/{athlete_id}/log-hours")
@app.post("/athletes/{athlete_id}/log-hours")
def log_cara_hours(athlete_id: str, payload: HoursUpdate):
    athlete = next(
        (a for a in athletes if a["id"] == athlete_id),
        None,
    )

    if athlete is None:
        raise HTTPException(
            status_code=404,
            detail="Athlete not found",
        )

    if athlete["status"] == "HITL Pending":
        raise HTTPException(
            status_code=409,
            detail="Resolve the pending Director review before logging more hours",
        )

    athlete["cara_hours"] += payload.extra_hours

    if athlete["cara_hours"] >= CARA_WEEKLY_LIMIT:
        athlete["status"] = "HITL Pending"

        athlete["ai_alert"] = (
            f"Demo threshold exceeded: {athlete['cara_hours']} hours recorded "
            f"against the configured {CARA_WEEKLY_LIMIT}-hour weekly threshold. "
            "Director review required."
        )

        message = (
            f"SENSE: {athlete['name']} is at "
            f"{athlete['cara_hours']}/{CARA_WEEKLY_LIMIT} hours. "
            "PLAN: Flagged for review. "
            "ACT: Awaiting Director decision."
        )



    else:
        athlete["status"] = "Eligible"
        athlete["ai_alert"] = None

        message = (
            f"{athlete['name']} recorded "
            f"{athlete['cara_hours']}/{CARA_WEEKLY_LIMIT} hours."
        )

    sync_state()

    audit(
        "staff_demo",
        "log_hours",
        {
            "athlete_id": athlete_id,
            "extra_hours": payload.extra_hours,
            "resulting_hours": athlete["cara_hours"],
            "status": athlete["status"],
        },
    )

    log_agent("A1 Compliance Sentinel", message)

    hitl_required = athlete["status"] == "HITL Pending"
    trace = {
        "agent": "A1 Compliance Sentinel",
        "summary": (
            f"{athlete['name']} reached {athlete['cara_hours']}/{CARA_WEEKLY_LIMIT}h "
            "-> locked into HITL Pending for Director review"
            if hitl_required
            else f"{athlete['name']} logged +{payload.extra_hours}h "
            f"({athlete['cara_hours']}/{CARA_WEEKLY_LIMIT}h) -> within weekly limit"
        ),
        "steps": [
            {
                "stage": "Sense",
                "detail": (
                    f"Recorded +{payload.extra_hours}h for {athlete['name']} "
                    f"(new total: {athlete['cara_hours']}h)."
                ),
                "status": "ok",
            },
            {
                "stage": "Guardrail Check",
                "detail": (
                    f"Threshold check {athlete['cara_hours']}h >= {CARA_WEEKLY_LIMIT}h triggered."
                    if hitl_required
                    else f"Threshold check {athlete['cara_hours']}h < {CARA_WEEKLY_LIMIT}h passed."
                ),
                "status": "blocked" if hitl_required else "ok",
            },
            {
                "stage": "HITL Gate",
                "detail": (
                    "Locked further hour logging (HTTP 409) until Director approves or caps."
                    if hitl_required
                    else "No human review required."
                ),
                "status": "pending" if hitl_required else "ok",
            },
        ],
        "rejected_candidates": [],
    }

    return {
        **athlete,
        "trace": trace,
    }


@app.post("/api/athletes/{athlete_id}/hitl")
@app.post("/athletes/{athlete_id}/hitl")
def resolve_hitl(athlete_id: str, payload: HitlDecision):
    athlete = next(
        (a for a in athletes if a["id"] == athlete_id),
        None,
    )

    if athlete is None:
        raise HTTPException(
            status_code=404,
            detail="Athlete not found",
        )

    if athlete["status"] != "HITL Pending":
        raise HTTPException(
            status_code=409,
            detail="No pending Director review for this athlete",
        )

    previous_hours = athlete["cara_hours"]

    if payload.decision == "approve":
        athlete["status"] = "Director Approved (Demo)"
        athlete["ai_alert"] = None

        message = (
            f"Director demo approval recorded for {athlete['name']}. "
            "This does not represent an official NCAA waiver."
        )

    else:
        athlete["cara_hours"] = CARA_WEEKLY_LIMIT
        athlete["status"] = "Restricted (Demo)"
        athlete["ai_alert"] = None

        message = (
            f"Director rejected the demo exception for {athlete['name']}; "
            f"displayed hours capped at {CARA_WEEKLY_LIMIT}."
        )

    sync_state()

    audit(
        "director_demo",
        payload.decision,
        {
            "athlete_id": athlete_id,
            "hours_before": previous_hours,
            "hours_after": athlete["cara_hours"],
        },
    )

    log_agent(
        "A1 Compliance Sentinel - Director Review",
        message,
    )

    return athlete


# ============================================================
# GEMINI AI INTEGRATION
# ============================================================

def gemini_assessment(athlete: dict) -> dict:
    api_key = os.getenv("GEMINI_API_KEY")

    # Deterministic fallback if Gemini is not configured.
    if not api_key:
        return {
            "provider": "deterministic_fallback",
            "model": None,
            "assessment": (
                "Gemini is not configured. Deterministic assessment: "
                f"{athlete['cara_hours']} of {CARA_WEEKLY_LIMIT} "
                "configured weekly hours recorded. "
                + (
                    "Director review is pending."
                    if athlete["status"] == "HITL Pending"
                    else "Continue monitoring recorded hours."
                )
            ),
            "risk_level": (
                "high"
                if athlete["cara_hours"] > CARA_WEEKLY_LIMIT
                else "watch"
                if athlete["cara_hours"] >= CARA_WEEKLY_LIMIT - 2
                else "low"
            ),
            "recommendation": (
                "Review with the compliance director; "
                "this demo does not determine NCAA eligibility."
            ),
            "human_review_required": (
                athlete["status"] == "HITL Pending"
            ),
            "_rejected_candidates": [],
        }

    model = os.getenv(
        "GEMINI_MODEL",
        "gemini-2.5-flash",
    )

    prompt = (
        "You are an assistant supporting a collegiate athletics "
        "compliance staff member. Analyze only the supplied demo data. "
        "Do not claim to make an official NCAA eligibility decision "
        "or provide legal advice. The 20-hour value is a configurable "
        "demo threshold, not a substitute for verifying current "
        "governing-body rules and applicable exceptions. "
        "Return concise JSON with risk_level (low/watch/high), "
        "assessment, recommendation, and human_review_required (boolean). "
        f"Demo athlete data: {json.dumps(athlete)}. "
        f"Configured demo threshold: {CARA_WEEKLY_LIMIT} hours."
    )

    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"{model}:generateContent"
    )

    body = {
        "contents": [
            {
                "parts": [
                    {"text": prompt}
                ]
            }
        ],
        "generationConfig": {
            "responseMimeType": "application/json",
            "responseSchema": {
                "type": "OBJECT",
                "properties": {
                    "risk_level": {
                        "type": "STRING",
                        "enum": ["low", "watch", "high"],
                    },
                    "assessment": {
                        "type": "STRING",
                    },
                    "recommendation": {
                        "type": "STRING",
                    },
                    "human_review_required": {
                        "type": "BOOLEAN",
                    },
                },
                "required": [
                    "risk_level",
                    "assessment",
                    "recommendation",
                    "human_review_required",
                ],
            },
        },
    }

    request = urllib.request.Request(
        url,
        data=json.dumps(body).encode(),
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
        },
        method="POST",
    )

    rejected_candidates = []

    try:
        with urllib.request.urlopen(
            request,
            timeout=20,
        ) as response:
            result = json.loads(
                response.read().decode()
            )

        response_text = (
            result["candidates"][0]["content"]["parts"][0]["text"]
        )

        parsed = json.loads(response_text)

        if parsed.get("risk_level") not in {
            "low",
            "watch",
            "high",
        }:
            raise ValueError("Unexpected risk_level")

        for field in (
            "assessment",
            "recommendation",
        ):
            if (
                not isinstance(parsed.get(field), str)
                or not parsed[field].strip()
            ):
                raise ValueError(f"Invalid {field}")

        if not isinstance(
            parsed.get("human_review_required"),
            bool,
        ):
            raise ValueError(
                "Invalid human_review_required"
            )

        # A pending Director review must never be removed
        # by an AI-generated response.
        if (
            athlete["status"] == "HITL Pending"
            and parsed["human_review_required"] is False
        ):
            rejected_candidates.append(
                {
                    "candidate": "human_review_required=false",
                    "reason": "Guardrail prevented LLM from clearing pending Director review.",
                }
            )

        parsed["human_review_required"] = (
            parsed["human_review_required"]
            or athlete["status"] == "HITL Pending"
        )

        return {
            "provider": "gemini",
            "model": model,
            **parsed,
            "_rejected_candidates": rejected_candidates,
        }

    except (
        urllib.error.URLError,
        urllib.error.HTTPError,
        TimeoutError,
        KeyError,
        IndexError,
        ValueError,
    ) as exc:
        logger.warning("A1 compliance Gemini call failed", exc_info=exc)
        rejected_candidates.append(
            {
                "candidate": "gemini_response",
                "reason": "LLM call or schema validation failed; deterministic fallback used.",
            }
        )

        return {
            "provider": "deterministic_fallback",
            "model": model,
            "assessment": (
                "Live AI assessment could not be completed or validated. "
                f"Deterministic assessment: "
                f"{athlete['cara_hours']}/{CARA_WEEKLY_LIMIT} demo hours."
            ),
            "risk_level": (
                "high"
                if athlete["cara_hours"] > CARA_WEEKLY_LIMIT
                else "watch"
                if athlete["cara_hours"] >= CARA_WEEKLY_LIMIT - 2
                else "low"
            ),
            "recommendation": (
                "Refer any threshold concern to the compliance director; "
                "verify governing rules separately."
            ),
            "human_review_required": (
                athlete["status"] == "HITL Pending"
            ),
            "_rejected_candidates": rejected_candidates,
        }


@app.post("/api/agents/compliance/assess")
def assess_compliance(payload: ComplianceQuery):
    athlete = next(
        (a for a in athletes if a["id"] == payload.athlete_id),
        None,
    )

    if athlete is None:
        raise HTTPException(
            status_code=404,
            detail="Athlete not found",
        )

    assessment = gemini_assessment(athlete)
    rejected_candidates = assessment.pop("_rejected_candidates", [])

    trace = {
        "agent": "A1 Compliance Sentinel",
        "summary": (
            f"Evaluated {athlete['name']} ({athlete['cara_hours']}/{CARA_WEEKLY_LIMIT}h) "
            f"-> {assessment['risk_level']} risk "
            + (
                "-> Director approval required"
                if assessment["human_review_required"]
                else "-> monitoring"
            )
        ),
        "steps": [
            {
                "stage": "Sense",
                "detail": (
                    f"Loaded {athlete['name']}: {athlete['cara_hours']}/{CARA_WEEKLY_LIMIT}h, "
                    f"status={athlete['status']}."
                ),
                "status": "ok",
            },
            {
                "stage": "Plan",
                "detail": f"Generated risk assessment via {assessment['provider']}.",
                "status": (
                    "fallback"
                    if assessment["provider"] == "deterministic_fallback"
                    else "ok"
                ),
            },
            {
                "stage": "Guardrail Check",
                "detail": (
                    "Enforced immutable HITL Pending lock (LLM cannot override)."
                    if athlete["status"] == "HITL Pending"
                    else "Validated structured compliance output schema."
                ),
                "status": "blocked" if rejected_candidates else "ok",
            },
            {
                "stage": "HITL Gate",
                "detail": (
                    "Director waiver or cap decision required."
                    if assessment["human_review_required"]
                    else "Advisory assessment only; no state mutated."
                ),
                "status": "pending" if assessment["human_review_required"] else "ok",
            },
        ],
        "rejected_candidates": rejected_candidates,
    }

    log_agent(
        "A1 Compliance Sentinel",
        (
            f"Assessment completed via {assessment['provider']} "
            f"for {athlete['name']} "
            f"({assessment['risk_level']} risk)."
        ),
    )

    audit(
        "A1_agent",
        "compliance_assessment",
        {
            "athlete_id": athlete["id"],
            "provider": assessment["provider"],
            "risk_level": assessment["risk_level"],
        },
    )

    return {
        "athlete": athlete,
        **assessment,
        "trace": trace,
    }


# ============================================================
# A7 — DYNAMIC YIELD / TICKET PRICING
# ============================================================

@app.post("/api/games/{game_id}/reprice")
@app.post("/games/{game_id}/reprice")
def run_dynamic_pricing(game_id: str):
    game = next(
        (g for g in games if g["id"] == game_id),
        None,
    )

    if game is None:
        raise HTTPException(
            status_code=404,
            detail="Game not found",
        )

    sold_ratio = (
        game["total_seats"] - game["seats_left"]
    ) / game["total_seats"]
    old_price = game["current_price"]
    rejected_candidates = []

    if sold_ratio >= 0.70:
        raw_price = int(old_price * 1.25)
        proposed_price = min(game["ceiling_price"], raw_price)
        if raw_price > game["ceiling_price"]:
            rejected_candidates.append(
                {
                    "candidate_price": raw_price,
                    "reason": (
                        f"Exceeded demo ceiling (${game['ceiling_price']}); "
                        f"clamped to ${proposed_price}."
                    ),
                }
            )

        reason = (
            f"High demand ({int(sold_ratio * 100)}% sold). "
            f"Proposed price increase from ${old_price} to ${proposed_price} "
            f"within demo ceiling (${game['ceiling_price']})."
        )

    elif sold_ratio <= 0.40:
        raw_price = int(old_price * 0.85)
        proposed_price = max(game["floor_price"], raw_price)
        if raw_price < game["floor_price"]:
            rejected_candidates.append(
                {
                    "candidate_price": raw_price,
                    "reason": (
                        f"Below demo floor (${game['floor_price']}); "
                        f"clamped to ${proposed_price}."
                    ),
                }
            )

        reason = (
            f"Low velocity ({int(sold_ratio * 100)}% sold). "
            f"Proposed price reduction from ${old_price} to ${proposed_price} "
            f"within demo floor (${game['floor_price']})."
        )

    else:
        proposed_price = old_price
        reason = "Demand balanced. Holding demo price."

    proposal_id = str(uuid.uuid4())
    supersede_pending_proposals("pricing", "game_id", game_id)
    save_proposal(
        proposal_id,
        agent="A7",
        kind="pricing",
        payload={
            "game_id": game_id,
            "matchup": game["matchup"],
            "current_price": old_price,
            "proposed_price": proposed_price,
            "floor_price": game["floor_price"],
            "ceiling_price": game["ceiling_price"],
            "sold_ratio": sold_ratio,
            "rationale": reason,
        },
        status="pending",
    )

    trace = {
        "agent": "A7 Dynamic Yield Agent",
        "summary": (
            f"{game['matchup']} ({int(sold_ratio * 100)}% sold) "
            f"-> proposed ${old_price} -> ${proposed_price} -> awaiting approval"
        ),
        "steps": [
            {
                "stage": "Sense",
                "detail": (
                    f"{game['total_seats'] - game['seats_left']}/{game['total_seats']} "
                    f"seats sold ({int(sold_ratio * 100)}% sell-through)."
                ),
                "status": "ok",
            },
            {
                "stage": "Plan",
                "detail": f"Rule engine computed target price ${proposed_price}.",
                "status": "ok",
            },
            {
                "stage": "Guardrail Check",
                "detail": (
                    f"Enforced [${game['floor_price']}, ${game['ceiling_price']}] price bounds."
                ),
                "status": "blocked" if rejected_candidates else "ok",
            },
            {
                "stage": "HITL Gate",
                "detail": "Pricing proposal persisted to SQLite; awaiting approval.",
                "status": "pending",
            },
        ],
        "rejected_candidates": rejected_candidates,
    }

    log_agent(
        "A7 Dynamic Yield Agent",
        (
            f"{game['matchup']}: proposed ${old_price} -> ${proposed_price} "
            f"(pending approval). {reason}"
        ),
    )

    audit(
        "A7_agent",
        "reprice_proposed",
        {
            "game_id": game_id,
            "proposal_id": proposal_id,
            "current_price": old_price,
            "proposed_price": proposed_price,
        },
    )

    return {
        "proposal_id": proposal_id,
        "status": "pending",
        "requires_approval": True,
        "game": game,
        "current_price": old_price,
        "proposed_price": proposed_price,
        "rationale": reason,
        "trace": trace,
    }


@app.post("/api/games/{game_id}/reprice/approve")
@app.post("/games/{game_id}/reprice/approve")
def approve_dynamic_pricing(game_id: str, payload: PricingApprovalRequest):
    record = get_proposal(payload.proposal_id)

    if (
        record is None
        or record["kind"] != "pricing"
        or record["status"] != "pending"
        or record["payload"].get("game_id") != game_id
    ):
        raise HTTPException(
            status_code=404,
            detail="Pricing proposal not found or already processed.",
        )

    game = next(
        (g for g in games if g["id"] == game_id),
        None,
    )

    if game is None:
        raise HTTPException(
            status_code=404,
            detail="Game not found",
        )

    old_price = game["current_price"]
    proposed_price = record["payload"]["proposed_price"]

    if payload.decision == "approve":
        bounded_price = max(
            game["floor_price"],
            min(game["ceiling_price"], proposed_price),
        )
        game["current_price"] = bounded_price
        sync_state()
        update_proposal_status(payload.proposal_id, "approved")

        audit(
            "director_demo",
            "reprice_approved",
            {
                "game_id": game_id,
                "proposal_id": payload.proposal_id,
                "price_before": old_price,
                "price_after": bounded_price,
            },
        )
        log_agent(
            "A7 Dynamic Yield Agent",
            f"{game['matchup']}: approved ${old_price} -> ${bounded_price}.",
        )
        message = f"Approved price update to ${bounded_price}."
        final_status = "approved"
    else:
        update_proposal_status(payload.proposal_id, "rejected")
        audit(
            "director_demo",
            "reprice_rejected",
            {
                "game_id": game_id,
                "proposal_id": payload.proposal_id,
                "price_kept": old_price,
                "rejected_price": proposed_price,
            },
        )
        log_agent(
            "A7 Dynamic Yield Agent",
            f"{game['matchup']}: rejected ${proposed_price}; kept ${old_price}.",
        )
        message = f"Rejected price proposal; ticket price remains ${old_price}."
        final_status = "rejected"

    return {
        "status": final_status,
        "proposal_id": payload.proposal_id,
        "game": game,
        "price_before": old_price,
        "price_after": game["current_price"],
        "message": message,
    }


# ============================================================
# A9 — FAN CONCIERGE / DEMO TICKET BOOKING
# ============================================================

@app.post("/api/games/{game_id}/book")
@app.post("/games/{game_id}/book")
def book_ticket(game_id: str):
    game = next(
        (g for g in games if g["id"] == game_id),
        None,
    )

    if game is None:
        raise HTTPException(
            status_code=404,
            detail="Game not found",
        )

    if game["seats_left"] <= 0:
        raise HTTPException(
            status_code=400,
            detail="Sold out",
        )

    game["seats_left"] -= 1

    sync_state()

    log_agent(
        "A9 Fan Concierge",
        (
            f"Demo booking recorded for {game['matchup']} "
            f"at ${game['current_price']}."
        ),
    )

    return {
        "status": "confirmed_demo",
        "ticket_price": game["current_price"],
        "seats_left": game["seats_left"],
        "message": (
            "Demo reservation only; "
            "no payment or real ticket issued."
        ),
    }


# ============================================================
# MCP STREAMABLE HTTP TRANSPORT
# ============================================================

# mcp_server.py will define the actual MCP tools.
# This exposes that server through the FastAPI application.

from mcp_server import mcp
from schedule_agent import router as schedule_router

app.include_router(schedule_router)
app.mount(
    "/mcp",
    mcp.streamable_http_app(),
)


# ============================================================
# A9 — AI FAN CONCIERGE
# ============================================================

from pydantic import BaseModel, Field
import asyncio


class FanQuery(BaseModel):
    message: str = Field(min_length=2, max_length=1000)


@app.post("/api/fan/ask")
async def fan_concierge(query: FanQuery):
    """Answer fan questions using Gemini and the MCP games tool."""

    try:
        from gemini_mcp_agent import run_gemini_mcp_agent

        result = await run_gemini_mcp_agent(
            "You are the Collegiate Athletics Fan Concierge. "
            "Answer using only the application's available game and ticket data. "
            "Help fans discover games and recommend suitable matches based on "
            "their stated preferences. Include available seats, venue, date, "
            "and current price when relevant. Never claim a booking is complete. "
            "The fan must use the booking button for that. "
            "Do not invent games, prices, dates, or availability.\n\n"
            f"Fan question: {query.message}"
        )

        tools_executed = result.get("tools_executed", [])
        tool_calls = result.get("tool_calls", [])
        rejected_candidates = result.get("rejected_candidates", [])

        trace = {
            "agent": "A9 AI Fan Concierge",
            "summary": (
                f"Answered fan query using {len(tools_executed)} MCP tool call(s) "
                "-> booking kept as explicit UI action"
            ),
            "steps": [
                {
                    "stage": "Sense",
                    "detail": f"Received fan query ({len(query.message)} chars).",
                    "status": "ok",
                },
                {
                    "stage": "Plan",
                    "detail": (
                        f"Executed MCP tools: {', '.join(tools_executed)}."
                        if tools_executed
                        else "Answered directly via Gemini without MCP tool invocation."
                    ),
                    "tools": tool_calls,
                    "status": "ok",
                },
                {
                    "stage": "Guardrail Check",
                    "detail": (
                        "Enforced MCP read-only allowlist (mutating booking tool excluded)."
                    ),
                    "status": "blocked" if rejected_candidates else "ok",
                },
                {
                    "stage": "HITL Gate",
                    "detail": "Fan must click Book Demo Ticket in UI to reserve seats.",
                    "status": "ok",
                },
            ],
            "rejected_candidates": rejected_candidates,
        }

        return {
            "answer": result["answer"],
            "provider": result.get("provider", "unknown"),
            "model": result.get("model"),
            "tools_executed": tools_executed,
            "mode": "live",
            "trace": trace,
        }

    except Exception as exc:
        logger.warning("A9 Fan Concierge live call failed", exc_info=exc)
        # Clearly labelled deterministic fallback.
        trace = {
            "agent": "A9 AI Fan Concierge",
            "summary": (
                "Live MCP concierge unavailable. "
                "Using deterministic fallback guidance."
            ),
            "steps": [
                {
                    "stage": "Sense",
                    "detail": f"Received fan query ({len(query.message)} chars).",
                    "status": "ok",
                },
                {
                    "stage": "Plan",
                    "detail": "Live AI service unavailable; switched to deterministic fallback.",
                    "tools": [],
                    "status": "fallback",
                },
                {
                    "stage": "Guardrail Check",
                    "detail": "Read-only fallback response; no ticket state mutated.",
                    "status": "ok",
                },
                {
                    "stage": "HITL Gate",
                    "detail": "Fan must use UI listings to book demo tickets.",
                    "status": "ok",
                },
            ],
            "rejected_candidates": [],
        }

        return {
            "answer": (
                "The live AI concierge is temporarily unavailable. "
                "Please use the game listings below to compare available "
                "matches and ticket prices."
            ),
            "provider": "fallback",
            "model": None,
            "tools_executed": [],
            "mode": "fallback",
            "error": "live_concierge_unavailable",
            "trace": trace,
        }
