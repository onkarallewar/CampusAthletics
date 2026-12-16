
from __future__ import annotations

import json
import os
import urllib.request
import urllib.error
import uuid

from datetime import date, datetime, time
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field


router = APIRouter(
    prefix="/api/schedule",
    tags=["A2 Schedule Assistant"],
)

DEMO_DATE = "2026-12-14"


# ---------------------------------------------------------
# REQUEST MODELS
# ---------------------------------------------------------

class ScheduleRequest(BaseModel):
    athlete_id: str
    title: str = Field(min_length=3, max_length=120)
    location: str = Field(default="Campus", max_length=120)
    event_type: Literal[
        "Academic",
        "Training",
        "Practice",
        "Travel",
        "Personal",
    ]
    date: date
    start_time: time
    end_time: time


class ApprovalRequest(BaseModel):
    proposal_id: str
    option_index: int = Field(ge=0, le=5)


# ---------------------------------------------------------
# SHARED HELPERS
# ---------------------------------------------------------

def _main():
    import main
    return main


def _minutes(value: str) -> int:
    parsed = datetime.strptime(value, "%H:%M")
    return parsed.hour * 60 + parsed.minute


def _format_time(value: int) -> str:
    return f"{value // 60:02d}:{value % 60:02d}"


def _overlaps(
    start_a: int,
    end_a: int,
    start_b: int,
    end_b: int,
) -> bool:
    return start_a < end_b and start_b < end_a


# ---------------------------------------------------------
# PREPARE DEMONSTRATION SCHEDULE
# ---------------------------------------------------------

def _prepare_demo_schedule():
    app = _main()

    demo_timings = {
        "sch-1": ("06:30", "07:30"),
        "sch-2": ("10:00", "11:00"),
        "sch-3": ("15:30", "17:00"),
        "sch-4": ("18:00", "18:30"),
    }

    changed = False

    for item in app.schedule:

        if item.get("id") in demo_timings:
            start, end = demo_timings[item["id"]]

            if not item.get("start_time"):
                item["date"] = DEMO_DATE
                item["start_time"] = start
                item["end_time"] = end
                item["athlete_id"] = None
                item["demo_timing"] = True
                changed = True

        item.setdefault("date", DEMO_DATE)
        item.setdefault("athlete_id", None)

    if changed:
        app.sync_state()


# ---------------------------------------------------------
# GET ALL RELEVANT BUSY INTERVALS
# ---------------------------------------------------------

def _get_busy_intervals(request_data: dict) -> list:
    app = _main()
    _prepare_demo_schedule()

    busy = []

    for item in app.schedule:

        if item.get("date") != request_data["date"]:
            continue

        owner = item.get("athlete_id")

        # Include shared team events and this athlete's events.
        if owner not in (None, request_data["athlete_id"]):
            continue

        if not item.get("start_time") or not item.get("end_time"):
            continue

        busy.append({
            "id": item.get("id"),
            "title": item.get("title", "Scheduled event"),
            "start_time": item["start_time"],
            "end_time": item["end_time"],
            "location": item.get("location", ""),
            "type": item.get("type", ""),
            "athlete_id": owner,
        })

    return busy


# ---------------------------------------------------------
# DETECT SCHEDULE CONFLICTS
# ---------------------------------------------------------

def _get_conflicts(request_data: dict) -> list:

    new_start = _minutes(request_data["start_time"])
    new_end = _minutes(request_data["end_time"])

    conflicts = []

    for item in _get_busy_intervals(request_data):

        old_start = _minutes(item["start_time"])
        old_end = _minutes(item["end_time"])

        if _overlaps(
            new_start,
            new_end,
            old_start,
            old_end,
        ):
            conflicts.append({
                **item,
                "scope": (
                    "team event"
                    if item.get("athlete_id") is None
                    else "athlete commitment"
                ),
            })

    return conflicts


# ---------------------------------------------------------
# DETERMINISTIC FALLBACK SUGGESTIONS
# ---------------------------------------------------------

def _fallback_options(
    request_data: dict,
    conflicts: list,
) -> list:

    duration = (
        _minutes(request_data["end_time"])
        - _minutes(request_data["start_time"])
    )

    if duration <= 0 or duration > 720:
        raise ValueError("End time must be after start time.")

    busy_intervals = _get_busy_intervals(request_data)

    busy = [
        (
            _minutes(item["start_time"]),
            _minutes(item["end_time"]),
        )
        for item in busy_intervals
    ]

    options = []

    # Search between 7 AM and 8 PM in 30-minute intervals.
    for start in range(
        7 * 60,
        20 * 60 - duration + 1,
        30,
    ):
        end = start + duration

        if any(
            _overlaps(
                start,
                end,
                busy_start,
                busy_end,
            )
            for busy_start, busy_end in busy
        ):
            continue

        options.append({
            "start_time": _format_time(start),
            "end_time": _format_time(end),
            "reason": (
                "Available alternative that avoids "
                "the existing schedule conflicts."
            ),
        })

        if len(options) >= 5:
            break

    return options


# ---------------------------------------------------------
# GEMINI AI SCHEDULE SUGGESTIONS
# ---------------------------------------------------------

def _gemini_options(
    request_data: dict,
    conflicts: list,
    fallback: list,
) -> tuple:

    api_key = os.getenv("GEMINI_API_KEY")
    rejected_candidates = []

    if not api_key:
        return fallback, "deterministic_fallback", rejected_candidates

    model = os.getenv(
        "GEMINI_MODEL",
        "gemini-2.5-flash",
    )

    # Get every busy interval, not just the original conflicts.
    busy_intervals = _get_busy_intervals(request_data)

    prompt = {
        "contents": [
            {
                "parts": [
                    {
                        "text": (
                            "You are a collegiate athletics "
                            "schedule assistant. "

                            "Suggest up to three alternative "
                            "time slots for the athlete's commitment. "

                            "Use only the supplied date and "
                            "busy intervals. "

                            "Never overlap any busy interval. "

                            "Keep exactly the same duration. "

                            "Use 24-hour HH:MM time format. "

                            "Only suggest slots between 07:00 "
                            "and 20:00. "

                            "Return JSON with an alternatives "
                            "array. Each item must contain "
                            "start_time, end_time and reason. "

                            "Do not claim to change or approve "
                            "the schedule. "

                            f"Request: {json.dumps(request_data)}. "

                            f"Original conflicts: "
                            f"{json.dumps(conflicts)}. "

                            f"All busy intervals: "
                            f"{json.dumps(busy_intervals)}. "

                            f"Valid fallback slots: "
                            f"{json.dumps(fallback)}."
                        )
                    }
                ]
            }
        ],
        "generationConfig": {
            "responseMimeType": "application/json",
            "responseSchema": {
                "type": "OBJECT",
                "properties": {
                    "alternatives": {
                        "type": "ARRAY",
                        "items": {
                            "type": "OBJECT",
                            "properties": {
                                "start_time": {
                                    "type": "STRING"
                                },
                                "end_time": {
                                    "type": "STRING"
                                },
                                "reason": {
                                    "type": "STRING"
                                },
                            },
                            "required": [
                                "start_time",
                                "end_time",
                                "reason",
                            ],
                        },
                    }
                },
                "required": ["alternatives"],
            },
        },
    }

    url = (
        "https://generativelanguage.googleapis.com/"
        "v1beta/models/"
        f"{model}:generateContent"
    )

    req = urllib.request.Request(
        url,
        data=json.dumps(prompt).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
        },
        method="POST",
    )

    try:

        with urllib.request.urlopen(
            req,
            timeout=25,
        ) as response:

            result = json.loads(
                response.read().decode("utf-8")
            )

        response_text = (
            result["candidates"][0]
            ["content"]["parts"][0]["text"]
        )

        parsed = json.loads(response_text)
        raw_options = parsed["alternatives"]

        valid = []

        duration = (
            _minutes(request_data["end_time"])
            - _minutes(request_data["start_time"])
        )

        # Convert every busy interval to minutes.
        busy = [
            (
                _minutes(item["start_time"]),
                _minutes(item["end_time"]),
            )
            for item in busy_intervals
        ]

        for option in raw_options[:3]:
            raw_start = str(option.get("start_time", ""))
            raw_end = str(option.get("end_time", ""))
            slot_label = f"{raw_start}-{raw_end}"

            try:
                start = _minutes(raw_start)
                end = _minutes(raw_end)
            except (ValueError, TypeError):
                rejected_candidates.append({
                    "slot": slot_label,
                    "reason": "Invalid 24-hour HH:MM time format returned by AI.",
                })
                continue

            # Validate duration.
            if end - start != duration:
                rejected_candidates.append({
                    "slot": slot_label,
                    "reason": (
                        f"Duration mismatch ({end - start} min vs "
                        f"required {duration} min)."
                    ),
                })
                continue

            # Validate operating hours.
            if start < 7 * 60 or end > 20 * 60:
                rejected_candidates.append({
                    "slot": slot_label,
                    "reason": "Outside allowed 07:00-20:00 scheduling hours.",
                })
                continue

            # Validate against ALL existing events.
            colliding = next(
                (
                    item
                    for item in busy_intervals
                    if _overlaps(
                        start,
                        end,
                        _minutes(item["start_time"]),
                        _minutes(item["end_time"]),
                    )
                ),
                None,
            )
            if colliding is not None:
                rejected_candidates.append({
                    "slot": slot_label,
                    "reason": (
                        f"Overlaps {colliding['title']} "
                        f"({colliding['start_time']}-{colliding['end_time']})."
                    ),
                })
                continue

            valid.append({
                "start_time": raw_start,
                "end_time": raw_end,
                "reason": str(
                    option.get("reason", "")
                )[:300],
            })

        if valid:
            return valid, "gemini", rejected_candidates

    except (
        urllib.error.URLError,
        urllib.error.HTTPError,
        TimeoutError,
        KeyError,
        IndexError,
        ValueError,
        TypeError,
        AttributeError,
    ) as exc:
        rejected_candidates.append({
            "slot": "gemini_response",
            "reason": f"AI response validation fallback ({type(exc).__name__}).",
        })

    # If Gemini fails or returns invalid options,
    # use deterministic alternatives.
    return fallback, "deterministic_fallback", rejected_candidates


# ---------------------------------------------------------
# GET SCHEDULE AND ATHLETE DATA
# ---------------------------------------------------------

@router.get("")
def get_schedule():

    app = _main()

    _prepare_demo_schedule()

    return {
        "schedule": app.schedule,
        "athletes": app.athletes,
        "demo_date": DEMO_DATE,
        "timings_are_demo": True,
    }


# ---------------------------------------------------------
# ANALYZE A NEW ATHLETE COMMITMENT
# ---------------------------------------------------------

@router.post("/analyze")
def analyze_schedule(payload: ScheduleRequest):

    app = _main()

    athlete = next(
        (
            a
            for a in app.athletes
            if a["id"] == payload.athlete_id
        ),
        None,
    )

    if athlete is None:
        raise HTTPException(
            status_code=404,
            detail="Athlete not found.",
        )

    if payload.end_time <= payload.start_time:
        raise HTTPException(
            status_code=422,
            detail="End time must be later than start time.",
        )

    # Serialize the request and normalize time values.
    request_data = payload.model_dump(mode="json")

    request_data["start_time"] = (
        payload.start_time.strftime("%H:%M")
    )

    request_data["end_time"] = (
        payload.end_time.strftime("%H:%M")
    )

    # Detect existing conflicts.
    conflicts = _get_conflicts(request_data)

    rejected_candidates = []
    for conflict in conflicts:
        rejected_candidates.append({
            "slot": f"{request_data['start_time']}-{request_data['end_time']}",
            "reason": (
                f"Overlaps {conflict['title']} "
                f"({conflict['start_time']}-{conflict['end_time']})."
            ),
        })

    # If there are no conflicts, retain the requested time.
    if not conflicts:

        alternatives = [
            {
                "start_time": request_data["start_time"],
                "end_time": request_data["end_time"],
                "reason": (
                    "The requested time is available "
                    "and does not conflict with the schedule."
                ),
            }
        ]

        provider = "not_required"

    else:

        # Generate deterministic alternatives first.
        fallback = _fallback_options(
            request_data,
            conflicts,
        )

        # Ask Gemini to improve the suggestions.
        alternatives, provider, ai_rejected = _gemini_options(
            request_data,
            conflicts,
            fallback,
        )
        rejected_candidates.extend(ai_rejected)

    # Create and persist a proposal in SQLite. Nothing is added to the schedule yet.
    proposal_id = str(uuid.uuid4())

    app.save_proposal(
        proposal_id,
        agent="A2",
        kind="schedule",
        payload={
            "athlete_id": payload.athlete_id,
            "athlete_name": athlete["name"],
            "request": request_data,
            "conflicts": conflicts,
            "alternatives": alternatives,
            "rejected_candidates": rejected_candidates,
            "provider": provider,
        },
        status="pending",
    )

    if conflicts:
        first_conflict = conflicts[0]["title"]
        trace_summary = (
            f"Detected overlap with {first_conflict} -> "
            f"validated {len(alternatives)} open slot(s) -> waiting for approval"
        )
    else:
        trace_summary = (
            "No schedule conflicts detected -> requested slot ready for approval"
        )

    trace = {
        "agent": "A2 AI Schedule Assistant",
        "summary": trace_summary,
        "steps": [
            {
                "stage": "Sense",
                "detail": (
                    f"Checked {request_data['date']} "
                    f"{request_data['start_time']}-{request_data['end_time']} "
                    f"for {athlete['name']} against existing events."
                ),
                "status": "ok",
            },
            {
                "stage": "Plan",
                "detail": (
                    f"Generated {len(alternatives)} candidate slot(s) via {provider}."
                    if conflicts
                    else "Requested time is open; no rescheduling needed."
                ),
                "status": "fallback" if provider == "deterministic_fallback" else "ok",
            },
            {
                "stage": "Guardrail Check",
                "detail": (
                    f"Validated duration, 07:00-20:00 bounds, and zero overlaps "
                    f"({len(rejected_candidates)} rejected)."
                ),
                "status": "blocked" if rejected_candidates else "ok",
            },
            {
                "stage": "HITL Gate",
                "detail": "Proposal saved in SQLite; awaiting explicit user approval.",
                "status": "pending",
            },
        ],
        "rejected_candidates": rejected_candidates,
    }

    # Agent activity log.
    app.log_agent(
        "A2 AI Schedule Assistant",
        (
            f"Analyzed {payload.title} for "
            f"{athlete['name']}: "
            f"{len(conflicts)} conflict(s); "
            f"suggestions via {provider}."
        ),
    )

    # Audit log.
    app.audit(
        "schedule_assistant",
        "schedule_analyzed",
        {
            "athlete_id": payload.athlete_id,
            "title": payload.title,
            "conflict_count": len(conflicts),
            "provider": provider,
            "proposal_id": proposal_id,
        },
    )

    return {
        "proposal_id": proposal_id,
        "athlete": athlete["name"],
        "conflicts": conflicts,
        "has_conflicts": bool(conflicts),
        "alternatives": alternatives,
        "rejected_candidates": rejected_candidates,
        "trace": trace,
        "provider": provider,
        "model": (
            os.getenv(
                "GEMINI_MODEL",
                "gemini-2.5-flash",
            )
            if provider == "gemini"
            else None
        ),
        "requires_user_approval": True,
        "message": (
            "Review an alternative and approve it "
            "to add the commitment."
            if conflicts
            else
            "No schedule conflict detected. "
            "Review and approve to add the commitment."
        ),
    }


# ---------------------------------------------------------
# APPROVE A PROPOSED SCHEDULE CHANGE
# ---------------------------------------------------------

@router.post("/approve")
def approve_schedule(payload: ApprovalRequest):

    app = _main()

    record = app.get_proposal(payload.proposal_id)

    if (
        record is None
        or record["kind"] != "schedule"
        or record["status"] != "pending"
    ):
        raise HTTPException(
            status_code=404,
            detail=(
                "Proposal not found or already processed. "
                "Analyze again."
            ),
        )

    proposal = record["payload"]

    alternatives = proposal["alternatives"]

    if payload.option_index >= len(alternatives):
        raise HTTPException(
            status_code=422,
            detail="Invalid alternative selection.",
        )

    request_data = proposal["request"]

    selected = alternatives[payload.option_index]

    final_start = selected["start_time"]
    final_end = selected["end_time"]

    final_request = {
        **request_data,
        "start_time": final_start,
        "end_time": final_end,
    }

    # Recheck availability before approval.
    remaining_conflicts = _get_conflicts(final_request)

    if remaining_conflicts:
        raise HTTPException(
            status_code=409,
            detail=(
                "The selected time is no longer available. "
                "Analyze again."
            ),
        )

    athlete = next(
        (
            a
            for a in app.athletes
            if a["id"] == request_data["athlete_id"]
        ),
        None,
    )

    if athlete is None:
        raise HTTPException(
            status_code=404,
            detail="Athlete not found.",
        )

    # Create the approved commitment.
    new_item = {
        "id": f"commit-{uuid.uuid4().hex[:10]}",
        "time": datetime.strptime(
            final_start,
            "%H:%M",
        ).strftime("%I:%M %p"),
        "start_time": final_start,
        "end_time": final_end,
        "date": request_data["date"],
        "title": request_data["title"],
        "location": request_data["location"],
        "type": request_data["event_type"],
        "athlete_id": request_data["athlete_id"],
        "demo_timing": True,
    }

    # Persist the approved commitment.
    app.schedule.append(new_item)

    app.sync_state()

    # Audit log.
    app.audit(
        "athlete_demo",
        "schedule_commitment_approved",
        {
            "athlete_id": request_data["athlete_id"],
            "schedule_item_id": new_item["id"],
            "start_time": final_start,
            "end_time": final_end,
        },
    )

    # Agent activity log.
    app.log_agent(
        "A2 AI Schedule Assistant",
        (
            f"{athlete['name']} approved "
            f"{new_item['title']} "
            f"for {final_start}-{final_end}."
        ),
    )

    # Mark the processed proposal as approved in SQLite.
    app.update_proposal_status(payload.proposal_id, "approved")

    return {
        "status": "approved_demo",
        "schedule_item": new_item,
        "message": (
            "Commitment added to the demo schedule."
        ),
    }
