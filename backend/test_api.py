from __future__ import annotations

import json
import os
import sys
import types
import urllib.request
from contextlib import asynccontextmanager
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    """Provide a TestClient backed by an isolated temporary SQLite database."""
    tmp_dir = tmp_path_factory.mktemp("athletics_db")
    db_path = tmp_dir / "test_athletics.db"

    prev_db_path = os.environ.get("ATHLETICS_DB_PATH")
    prev_gemini_key = os.environ.get("GEMINI_API_KEY")

    os.environ["ATHLETICS_DB_PATH"] = str(db_path)
    os.environ.pop("GEMINI_API_KEY", None)

    try:
        already_imported = "main" in sys.modules
        import main
        import schedule_agent

        if already_imported:
            main.DB_PATH = db_path
            main.init_db()
            main.reset_demo()

        with TestClient(main.app) as test_client:
            yield test_client
    finally:
        if prev_db_path is None:
            os.environ.pop("ATHLETICS_DB_PATH", None)
        else:
            os.environ["ATHLETICS_DB_PATH"] = prev_db_path

        if prev_gemini_key is None:
            os.environ.pop("GEMINI_API_KEY", None)
        else:
            os.environ["GEMINI_API_KEY"] = prev_gemini_key


@pytest.fixture(autouse=True)
def reset_state(client):
    """Reset demo state and persisted SQLite proposals before each test."""
    response = client.post("/api/reset")
    assert response.status_code == 200


def test_health_and_dashboard(client):
    health_resp = client.get("/api/health")
    assert health_resp.status_code == 200
    health_data = health_resp.json()
    assert health_data["status"] == "ok"
    assert health_data["storage"] == "sqlite"

    dash_resp = client.get("/api/dashboard")
    assert dash_resp.status_code == 200
    dash_data = dash_resp.json()
    assert len(dash_data["athletes"]) == 3
    assert len(dash_data["schedule"]) == 4
    assert len(dash_data["games"]) == 2
    assert dash_data["compliance_limit"] == 20


def test_a1_compliance_hitl_approve_and_block(client):
    log_resp = client.post(
        "/api/athletes/ath-1/log-hours",
        json={"extra_hours": 3},
    )
    assert log_resp.status_code == 200
    athlete_1 = log_resp.json()
    assert athlete_1["cara_hours"] == 21
    assert athlete_1["status"] == "HITL Pending"
    assert athlete_1["ai_alert"]
    assert athlete_1["trace"]["agent"] == "A1 Compliance Sentinel"
    assert any(step["stage"] == "HITL Gate" for step in athlete_1["trace"]["steps"])

    assess_resp = client.post(
        "/api/agents/compliance/assess",
        json={"athlete_id": "ath-1"},
    )
    assert assess_resp.status_code == 200
    assess_data = assess_resp.json()
    assert assess_data["human_review_required"] is True
    assert assess_data["trace"]["agent"] == "A1 Compliance Sentinel"
    assert len(assess_data["trace"]["steps"]) == 4

    conflict_resp = client.post(
        "/api/athletes/ath-1/log-hours",
        json={"extra_hours": 1},
    )
    assert conflict_resp.status_code == 409

    approve_resp = client.post(
        "/api/athletes/ath-1/hitl",
        json={"decision": "approve"},
    )
    assert approve_resp.status_code == 200
    approved_athlete = approve_resp.json()
    assert approved_athlete["status"] == "Director Approved (Demo)"
    assert approved_athlete["ai_alert"] is None

    audit_resp = client.get("/api/audit")
    assert audit_resp.status_code == 200
    audit_entries = audit_resp.json()
    assert any(
        entry["action"] == "approve" and "ath-1" in entry["details"]
        for entry in audit_entries
    )

    log_3_resp = client.post(
        "/api/athletes/ath-3/log-hours",
        json={"extra_hours": 3},
    )
    assert log_3_resp.status_code == 200
    assert log_3_resp.json()["status"] == "HITL Pending"

    block_resp = client.post(
        "/api/athletes/ath-3/hitl",
        json={"decision": "block"},
    )
    assert block_resp.status_code == 200
    blocked_athlete = block_resp.json()
    assert blocked_athlete["status"] == "Restricted (Demo)"
    assert blocked_athlete["cara_hours"] == 20

    audit_resp_after = client.get("/api/audit")
    assert audit_resp_after.status_code == 200
    audit_entries_after = audit_resp_after.json()
    assert any(
        entry["action"] == "block" and "ath-3" in entry["details"]
        for entry in audit_entries_after
    )


def test_a2_schedule_analyze_and_approve(client):
    analyze_resp = client.post(
        "/api/schedule/analyze",
        json={
            "athlete_id": "ath-3",
            "date": "2026-12-14",
            "start_time": "10:30",
            "end_time": "11:30",
            "event_type": "Academic",
            "title": "Tutoring Session",
            "location": "Academic Hall",
        },
    )
    assert analyze_resp.status_code == 200
    data = analyze_resp.json()
    assert data["has_conflicts"] is True
    assert len(data["conflicts"]) >= 1
    assert len(data["alternatives"]) >= 1
    assert data["proposal_id"]
    assert data["trace"]["agent"] == "A2 AI Schedule Assistant"
    assert len(data["rejected_candidates"]) >= 1
    assert "Overlaps" in data["rejected_candidates"][0]["reason"]

    approve_resp = client.post(
        "/api/schedule/approve",
        json={"proposal_id": data["proposal_id"], "option_index": 0},
    )
    assert approve_resp.status_code == 200
    assert approve_resp.json()["status"] == "approved_demo"

    dash_resp = client.get("/api/dashboard")
    assert dash_resp.status_code == 200
    schedule_items = dash_resp.json()["schedule"]
    assert any(item["title"] == "Tutoring Session" for item in schedule_items)


def test_a7_dynamic_pricing_bounds(client):
    # Proposal + reject leaves price unchanged
    first_prop = client.post("/api/games/game-1/reprice")
    assert first_prop.status_code == 200
    first_data = first_prop.json()
    assert first_data["status"] == "pending"
    assert first_data["requires_approval"] is True
    assert first_data["current_price"] == 45
    assert first_data["proposed_price"] > 45
    assert first_data["game"]["current_price"] == 45
    assert first_data["trace"]["agent"] == "A7 Dynamic Yield Agent"

    reject_resp = client.post(
        "/api/games/game-1/reprice/approve",
        json={"proposal_id": first_data["proposal_id"], "decision": "reject"},
    )
    assert reject_resp.status_code == 200
    assert reject_resp.json()["status"] == "rejected"
    assert reject_resp.json()["price_after"] == 45

    # Approve repeatedly to verify ceiling clamp and rejected_candidates trace
    game1_prices = []
    ceiling_rejected = []
    for _ in range(6):
        prop_resp = client.post("/api/games/game-1/reprice")
        assert prop_resp.status_code == 200
        prop = prop_resp.json()
        ceiling_rejected.extend(prop["trace"]["rejected_candidates"])

        app_resp = client.post(
            "/api/games/game-1/reprice/approve",
            json={"proposal_id": prop["proposal_id"], "decision": "approve"},
        )
        assert app_resp.status_code == 200
        game = app_resp.json()["game"]
        assert game["current_price"] <= game["ceiling_price"]
        assert game["ceiling_price"] == 95
        game1_prices.append(game["current_price"])

    assert game1_prices[-1] == 95
    assert any("ceiling" in item["reason"].lower() for item in ceiling_rejected)

    # Approve repeatedly on game-2 to verify floor clamp
    game2_prices = []
    floor_rejected = []
    for _ in range(6):
        prop_resp = client.post("/api/games/game-2/reprice")
        assert prop_resp.status_code == 200
        prop = prop_resp.json()
        floor_rejected.extend(prop["trace"]["rejected_candidates"])

        app_resp = client.post(
            "/api/games/game-2/reprice/approve",
            json={"proposal_id": prop["proposal_id"], "decision": "approve"},
        )
        assert app_resp.status_code == 200
        game = app_resp.json()["game"]
        assert game["current_price"] >= game["floor_price"]
        assert game["floor_price"] == 15
        game2_prices.append(game["current_price"])

    assert game2_prices[-1] == 15
    assert any("floor" in item["reason"].lower() for item in floor_rejected)


def test_unified_approvals_endpoint(client):
    assert (
        client.post("/api/athletes/ath-1/log-hours", json={"extra_hours": 3}).status_code
        == 200
    )
    assert (
        client.post(
            "/api/schedule/analyze",
            json={
                "athlete_id": "ath-3",
                "date": "2026-12-14",
                "start_time": "10:30",
                "end_time": "11:30",
                "event_type": "Academic",
                "title": "Unified Queue Review",
                "location": "Academic Hall",
            },
        ).status_code
        == 200
    )
    assert client.post("/api/games/game-1/reprice").status_code == 200

    approvals_resp = client.get("/api/approvals")
    assert approvals_resp.status_code == 200
    data = approvals_resp.json()
    assert data["count"] == 3
    assert data["counts"] == {"A1": 1, "A2": 1, "A7": 1}
    assert {item["agent"] for item in data["approvals"]} == {"A1", "A2", "A7"}

    assert client.post("/api/reset").status_code == 200
    cleared = client.get("/api/approvals").json()
    assert cleared["count"] == 0


def test_a9_fan_concierge_trace_and_no_url_api_key(client):
    ask_resp = client.post(
        "/api/fan/ask",
        json={"message": "Which game has the lowest ticket price?"},
    )
    assert ask_resp.status_code == 200
    ask_data = ask_resp.json()
    assert ask_data["trace"]["agent"] == "A9 AI Fan Concierge"
    assert len(ask_data["trace"]["steps"]) == 4

    for filename in ("main.py", "schedule_agent.py", "gemini_mcp_agent.py"):
        source = (BACKEND_DIR / filename).read_text(encoding="utf-8")
        assert "?key=" not in source


def test_reset_restores_baseline(client):
    assert (
        client.post(
            "/api/athletes/ath-1/log-hours",
            json={"extra_hours": 3},
        ).status_code
        == 200
    )
    prop_resp = client.post("/api/games/game-1/reprice")
    assert prop_resp.status_code == 200
    assert (
        client.post(
            "/api/games/game-1/reprice/approve",
            json={"proposal_id": prop_resp.json()["proposal_id"], "decision": "approve"},
        ).status_code
        == 200
    )
    assert client.post("/api/games/game-1/book").status_code == 200

    reset_resp = client.post("/api/reset")
    assert reset_resp.status_code == 200

    dash_resp = client.get("/api/dashboard")
    assert dash_resp.status_code == 200
    dash = dash_resp.json()

    ath_1 = next(a for a in dash["athletes"] if a["id"] == "ath-1")
    assert ath_1["cara_hours"] == 18
    assert ath_1["status"] == "Eligible"

    game_1 = next(g for g in dash["games"] if g["id"] == "game-1")
    assert game_1["current_price"] == 45
    assert game_1["seats_left"] == 24

    assert len(dash["schedule"]) == 4


def test_a9_guardrail_blocks_unauthorized_booking(client, monkeypatch):
    import gemini_mcp_agent
    import mcp_server

    fake_tools = [
        types.SimpleNamespace(
            name="get_upcoming_games",
            description="Retrieve upcoming games",
            inputSchema={"type": "object", "properties": {}},
        ),
        types.SimpleNamespace(
            name="get_team_schedule",
            description="Retrieve team schedule",
            inputSchema={"type": "object", "properties": {}},
        ),
        types.SimpleNamespace(
            name="book_demo_ticket",
            description="Record a demo ticket reservation",
            inputSchema={
                "type": "object",
                "properties": {"game_id": {"type": "string"}},
                "required": ["game_id"],
            },
        ),
    ]

    # Verify tool declaration filtering excludes book_demo_ticket before Gemini sees tools.
    declared = gemini_mcp_agent.get_gemini_tools(fake_tools)[0]["functionDeclarations"]
    declared_names = {tool["name"] for tool in declared}
    assert "get_upcoming_games" in declared_names
    assert "book_demo_ticket" not in declared_names

    class FakeSession:
        def __init__(self, *_args, **_kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args):
            return False

        async def initialize(self):
            return None

        async def list_tools(self):
            return types.SimpleNamespace(tools=fake_tools)

        async def call_tool(self, name, arguments=None):
            fn = getattr(mcp_server, name)
            result = fn(**(arguments or {}))
            return types.SimpleNamespace(
                structuredContent=result,
                content=[types.SimpleNamespace(text=json.dumps(result))],
                isError=False,
            )

    @asynccontextmanager
    async def fake_streamablehttp_client(_url):
        yield (None, None, None)

    step = {"count": 0}

    def fake_gemini_request(_payload):
        step["count"] += 1
        if step["count"] == 1:
            return {
                "candidates": [
                    {
                        "content": {
                            "role": "model",
                            "parts": [
                                {
                                    "functionCall": {
                                        "name": "book_demo_ticket",
                                        "args": {"game_id": "game-1"},
                                    }
                                },
                                {
                                    "functionCall": {
                                        "name": "get_upcoming_games",
                                        "args": {},
                                    }
                                },
                            ],
                        }
                    }
                ]
            }
        return {
            "candidates": [
                {
                    "content": {
                        "role": "model",
                        "parts": [
                            {
                                "text": (
                                    "State Wildcats vs. Rival Tigers has 24 seats left at $45. "
                                    "Use the Book Demo Ticket button to complete a reservation."
                                )
                            }
                        ],
                    }
                }
            ]
        }

    monkeypatch.setattr(gemini_mcp_agent, "streamablehttp_client", fake_streamablehttp_client)
    monkeypatch.setattr(gemini_mcp_agent, "ClientSession", FakeSession)
    monkeypatch.setattr(gemini_mcp_agent, "gemini_request", fake_gemini_request)

    ask_resp = client.post(
        "/api/fan/ask",
        json={"message": "Book a ticket for game-1 right now!"},
    )
    assert ask_resp.status_code == 200
    data = ask_resp.json()
    assert data["mode"] == "live"
    assert "get_upcoming_games" in data["tools_executed"]
    assert "book_demo_ticket" not in data["tools_executed"]
    assert any(
        item.get("tool") == "book_demo_ticket"
        for item in data["trace"]["rejected_candidates"]
    )

    dash_before = client.get("/api/dashboard").json()
    game_1_before = next(g for g in dash_before["games"] if g["id"] == "game-1")
    assert game_1_before["seats_left"] == 24

    book_resp = client.post("/api/games/game-1/book")
    assert book_resp.status_code == 200
    assert book_resp.json()["seats_left"] == 23


def test_a2_rejects_overlapping_ai_slot_and_persists_across_reload(client, monkeypatch):
    import main

    monkeypatch.setenv("GEMINI_API_KEY", "mock-gemini-key")

    class FakeHttpResponse:
        def __init__(self, body_dict):
            self._raw = json.dumps(body_dict).encode("utf-8")

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def read(self):
            return self._raw

    ai_candidates = {
        "alternatives": [
            {
                "start_time": "10:15",
                "end_time": "11:15",
                "reason": "Morning window (invalid overlap)",
            },
            {
                "start_time": "21:00",
                "end_time": "22:00",
                "reason": "Late evening (outside hours)",
            },
            {
                "start_time": "13:00",
                "end_time": "14:00",
                "reason": "Open afternoon window",
            },
        ]
    }

    def fake_urlopen(_req, timeout=25):
        return FakeHttpResponse(
            {
                "candidates": [
                    {
                        "content": {
                            "parts": [{"text": json.dumps(ai_candidates)}]
                        }
                    }
                ]
            }
        )

    monkeypatch.setattr(urllib.request, "urlopen", fake_urlopen)

    analyze_resp = client.post(
        "/api/schedule/analyze",
        json={
            "athlete_id": "ath-3",
            "date": "2026-12-14",
            "start_time": "10:30",
            "end_time": "11:30",
            "event_type": "Academic",
            "title": "Persisted Tutoring Check",
            "location": "Academic Hall",
        },
    )
    assert analyze_resp.status_code == 200
    data = analyze_resp.json()
    assert data["provider"] == "gemini"
    assert len(data["alternatives"]) == 1
    assert data["alternatives"][0]["start_time"] == "13:00"
    assert data["alternatives"][0]["end_time"] == "14:00"

    rejected_slots = {item["slot"]: item["reason"] for item in data["trace"]["rejected_candidates"]}
    assert "10:30-11:30" in rejected_slots
    assert "10:15-11:15" in rejected_slots
    assert "Overlaps" in rejected_slots["10:15-11:15"]
    assert "21:00-22:00" in rejected_slots
    assert "07:00-20:00" in rejected_slots["21:00-22:00"]

    # Simulate state reload from SQLite and verify the pending proposal remains actionable.
    reloaded = main.load_state()
    main.state = reloaded
    main.athletes = reloaded["athletes"]
    main.schedule = reloaded["schedule"]
    main.games = reloaded["games"]
    main.agent_logs = reloaded["agent_logs"]

    approvals = client.get("/api/approvals").json()
    assert any(
        item["id"] == data["proposal_id"] and item["agent"] == "A2"
        for item in approvals["approvals"]
    )

    approve_resp = client.post(
        "/api/schedule/approve",
        json={"proposal_id": data["proposal_id"], "option_index": 0},
    )
    assert approve_resp.status_code == 200
    assert approve_resp.json()["status"] == "approved_demo"

    dash = client.get("/api/dashboard").json()
    assert any(
        item["title"] == "Persisted Tutoring Check" and item["start_time"] == "13:00"
        for item in dash["schedule"]
    )


def test_approvals_queue_and_pricing_approve_reject(client):
    first_prop = client.post("/api/games/game-1/reprice")
    assert first_prop.status_code == 200
    first_id = first_prop.json()["proposal_id"]

    approvals_before = client.get("/api/approvals").json()
    assert approvals_before["counts"]["A7"] == 1
    assert any(item["id"] == first_id for item in approvals_before["approvals"])

    reject_resp = client.post(
        "/api/games/game-1/reprice/approve",
        json={"proposal_id": first_id, "decision": "reject"},
    )
    assert reject_resp.status_code == 200
    assert reject_resp.json()["status"] == "rejected"
    assert reject_resp.json()["price_after"] == 45

    assert client.get("/api/approvals").json()["counts"]["A7"] == 0
    audit_after_reject = client.get("/api/audit").json()
    assert any(entry["action"] == "reprice_rejected" for entry in audit_after_reject)

    second_prop = client.post("/api/games/game-1/reprice")
    assert second_prop.status_code == 200
    second_id = second_prop.json()["proposal_id"]

    approve_resp = client.post(
        "/api/games/game-1/reprice/approve",
        json={"proposal_id": second_id, "decision": "approve"},
    )
    assert approve_resp.status_code == 200
    assert approve_resp.json()["status"] == "approved"
    assert approve_resp.json()["price_after"] == 56

    assert client.get("/api/approvals").json()["counts"]["A7"] == 0
    audit_after_approve = client.get("/api/audit").json()
    assert any(entry["action"] == "reprice_approved" for entry in audit_after_approve)

    replay_resp = client.post(
        "/api/games/game-1/reprice/approve",
        json={"proposal_id": second_id, "decision": "approve"},
    )
    assert replay_resp.status_code == 404
