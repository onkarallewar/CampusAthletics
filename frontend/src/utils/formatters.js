export async function readResponse(response) {
  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      result.detail ||
        result.message ||
        `Request failed (${response.status})`
    );
  }

  return result;
}

export function formatTime(value) {
  if (!value) return "—";

  const [hourText, minuteText] = value.split(":");
  const hour = Number(hourText);

  if (Number.isNaN(hour)) return value;

  const suffix = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;

  return `${displayHour}:${minuteText} ${suffix}`;
}

export function formatAthleteStatus(status) {
  if (status === "HITL Pending") return "Needs approval";
  if (status === "Director Approved (Demo)") return "Approved";
  if (status === "Restricted (Demo)") return "Restricted";
  return status;
}

function replaceArrowsAndCapitalize(text) {
  if (!text) return "";
  const normalized = text
    .replace(/(\$\d+)\s*(?:->|→)\s*(\$\d+)/g, "$1 to $2")
    .replace(/\s*(?:->|→)\s*/g, ". ")
    .replace(/\.\s+([a-z])/g, (_, ch) => `. ${ch.toUpperCase()}`);
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export function formatApprovalSummary(summary) {
  if (!summary) return "";

  const hoursMatch = summary.match(
    /^(\d+)\/(\d+)h logged\s*(?:->|→)\s*Director approval or cap required$/i
  );
  if (hoursMatch) {
    return `${hoursMatch[1]} of ${hoursMatch[2]} weekly hours logged. Director approval or cap required.`;
  }

  return replaceArrowsAndCapitalize(summary);
}

export function formatProviderLabel(provider, model) {
  if (provider === "gemini") {
    return model ? `Gemini (${model})` : "Gemini";
  }
  if (provider === "not_required") {
    return "Rule Check — Time Available";
  }
  return "Policy Rules Engine";
}

export function cleanActivityCopy(action) {
  if (!action) return "";

  const senseMatch = action.match(
    /^SENSE:\s*(.+?)\s+is at\s+([\d/]+)\s+hours\.\s*PLAN:.*$/i
  );
  if (senseMatch) {
    return `${senseMatch[1]} reached ${senseMatch[2]} weekly hours — flagged for Director review.`;
  }

  if (action.includes("Compliance demo initialized")) {
    return "Workspace initialized with local roster, schedule, and ticketing data.";
  }

  return replaceArrowsAndCapitalize(
    action
      .replaceAll("deterministic_fallback", "Policy Rules Engine")
      .replaceAll("via fallback", "via Policy Rules Engine")
      .replaceAll("via not_required", "via Rule Check")
      .replaceAll("HITL Pending", "Needs approval")
  );
}

export function cleanTraceSummary(summary) {
  if (!summary) return "";

  const lockedMatch = summary.match(
    /^(.+?)\s+reached\s+(\d+)\/(\d+)h\s*(?:->|→)\s*locked into HITL Pending for Director review$/i
  );
  if (lockedMatch) {
    return `${lockedMatch[1]} reached ${lockedMatch[2]} of ${lockedMatch[3]} weekly hours and is awaiting Director approval.`;
  }

  const normalMatch = summary.match(
    /^(.+?)\s+logged\s+\+(\d+)h\s*\((\d+)\/(\d+)h\)\s*(?:->|→)\s*within weekly limit$/i
  );
  if (normalMatch) {
    return `${normalMatch[1]} logged +${normalMatch[2]}h (${normalMatch[3]} of ${normalMatch[4]} weekly hours), within the weekly limit.`;
  }

  return replaceArrowsAndCapitalize(
    summary.replaceAll("HITL Pending", "Needs approval")
  );
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function formatShortDate(isoDate) {
  if (!isoDate || typeof isoDate !== "string") return "";
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoDate;
  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  );
  if (Number.isNaN(date.getTime())) return isoDate;
  return `${WEEKDAYS[date.getUTCDay()]}, ${date.getUTCDate()} ${
    MONTHS[date.getUTCMonth()]
  }`;
}

export function getInitials(name) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const DEMO_SCHEDULE_FALLBACKS = {
  "sch-1": { start: "06:30", end: "07:30" },
  "sch-2": { start: "10:00", end: "11:00" },
  "sch-3": { start: "15:30", end: "17:00" },
  "sch-4": { start: "18:00", end: "18:30" },
};

export function parseTimeToMinutes(value) {
  if (!value || typeof value !== "string") return null;
  const trimmed = value.trim();

  const amPmMatch = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (amPmMatch) {
    let hour = Number(amPmMatch[1]);
    const minute = Number(amPmMatch[2]);
    const period = amPmMatch[3].toUpperCase();
    if (
      Number.isNaN(hour) ||
      Number.isNaN(minute) ||
      hour < 1 ||
      hour > 12 ||
      minute < 0 ||
      minute > 59
    ) {
      return null;
    }
    if (period === "AM") {
      hour = hour === 12 ? 0 : hour;
    } else {
      hour = hour === 12 ? 12 : hour + 12;
    }
    return hour * 60 + minute;
  }

  const hhmmMatch = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (hhmmMatch) {
    const hour = Number(hhmmMatch[1]);
    const minute = Number(hhmmMatch[2]);
    if (
      Number.isNaN(hour) ||
      Number.isNaN(minute) ||
      hour < 0 ||
      hour > 23 ||
      minute < 0 ||
      minute > 59
    ) {
      return null;
    }
    return hour * 60 + minute;
  }

  return null;
}

function minutesToHhmm(totalMinutes) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const h = String(Math.floor(clamped / 60)).padStart(2, "0");
  const m = String(clamped % 60).padStart(2, "0");
  return `${h}:${m}`;
}

export function getScheduleItemInterval(item) {
  if (!item) return { start: null, end: null, startStr: "", endStr: "" };

  const fallback = DEMO_SCHEDULE_FALLBACKS[item.id];
  const startStr = item.start_time || fallback?.start || "";
  const endStr = item.end_time || fallback?.end || "";

  let start = parseTimeToMinutes(startStr);
  let end = parseTimeToMinutes(endStr);

  if (start === null && item.time) {
    start = parseTimeToMinutes(item.time);
  }
  if (start !== null && end === null) {
    end = Math.min(23 * 60 + 59, start + 60);
  }

  return {
    start,
    end,
    startStr: start !== null ? startStr || minutesToHhmm(start) : "",
    endStr: end !== null ? endStr || minutesToHhmm(end) : "",
  };
}

export function intervalsOverlap(startA, endA, startB, endB) {
  return (
    startA !== null &&
    endA !== null &&
    startB !== null &&
    endB !== null &&
    startA < endB &&
    startB < endA
  );
}

export function formatConsistentClock(value) {
  if (!value || typeof value !== "string") return "";
  const trimmed = value.trim();

  const h24 = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (h24) {
    const h = String(Number(h24[1])).padStart(2, "0");
    const m = h24[2];
    const s = (h24[3] || "00").padStart(2, "0");
    return `${h}:${m}:${s}`;
  }

  const h12 = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (h12) {
    let h = Number(h12[1]);
    const m = h12[2];
    const s = (h12[3] || "00").padStart(2, "0");
    const period = h12[4].toUpperCase();
    if (period === "AM") {
      h = h === 12 ? 0 : h;
    } else {
      h = h === 12 ? 12 : h + 12;
    }
    return `${String(h).padStart(2, "0")}:${m}:${s}`;
  }

  return trimmed;
}

export function clockToSeconds(value) {
  const normalized = formatConsistentClock(value);
  const match = normalized.match(/^(\d{2}):(\d{2}):(\d{2})$/);
  if (!match) return null;
  return (
    Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])
  );
}

export function formatShortClock(value) {
  const normalized = formatConsistentClock(value);
  if (!normalized) return "";
  const match = normalized.match(/^(\d{2}):(\d{2})(?::\d{2})?$/);
  return match ? `${match[1]}:${match[2]}` : normalized;
}

export function getAgentCode(agentName) {
  if (!agentName || typeof agentName !== "string") return "";
  const match = agentName.match(/\b(A1|A2|A7|A9)\b/i);
  return match ? match[1].toUpperCase() : "";
}
