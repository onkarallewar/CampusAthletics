from __future__ import annotations

import os
import sys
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
    """Reset demo state and pending schedule proposals before each test."""
    import schedule_agent

    response = client.post("/api/reset")
    assert response.status_code == 200
    schedule_agent.PROPOSALS.clear()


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
    game1_prices = []
    for _ in range(6):
        resp = client.post("/api/games/game-1/reprice")
        assert resp.status_code == 200
        game = resp.json()["game"]
        assert game["current_price"] <= game["ceiling_price"]
        assert game["ceiling_price"] == 95
        game1_prices.append(game["current_price"])

    assert game1_prices[-1] > 45
    assert max(game1_prices) <= 95

    game2_prices = []
    for _ in range(6):
        resp = client.post("/api/games/game-2/reprice")
        assert resp.status_code == 200
        game = resp.json()["game"]
        assert game["current_price"] >= game["floor_price"]
        assert game["floor_price"] == 15
        game2_prices.append(game["current_price"])

    assert game2_prices[-1] < 20
    assert min(game2_prices) >= 15


def test_reset_restores_baseline(client):
    assert (
        client.post(
            "/api/athletes/ath-1/log-hours",
            json={"extra_hours": 3},
        ).status_code
        == 200
    )
    assert client.post("/api/games/game-1/reprice").status_code == 200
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
