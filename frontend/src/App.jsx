import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Battery,
  Calendar,
  CheckCircle,
  Cpu,
  Loader2,
  MapPin,
  MessageSquare,
  Monitor,
  RotateCcw,
  Send,
  ShieldCheck,
  Signal,
  Smartphone,
  Sparkles,
  Ticket,
  TrendingUp,
  Wifi,
  X,
  XCircle,
} from "lucide-react";
import "./App.css";

const API_BASE =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

const DEMO_DATE = "2026-12-14";

const FAN_QUICK_PROMPTS = [
  "Upcoming games & ticket prices?",
  "Show me the team schedule",
  "Which games have seats left?",
];

const ACTIVE_AGENTS = [
  { id: "a1", name: "A1 Compliance" },
  { id: "a2", name: "A2 Schedule" },
  { id: "a7", name: "A7 Yield" },
  { id: "a9", name: "A9 Concierge" },
];

async function readResponse(response) {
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

function formatTime(value) {
  if (!value) return "—";

  const [hourText, minuteText] = value.split(":");
  const hour = Number(hourText);

  if (Number.isNaN(hour)) return value;

  const suffix = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;

  return `${displayHour}:${minuteText} ${suffix}`;
}

function ScheduleAssistant({
  compact = false,
  athletes,
  scheduleAthlete,
  setScheduleAthlete,
  scheduleTitle,
  setScheduleTitle,
  scheduleLocation,
  setScheduleLocation,
  scheduleType,
  setScheduleType,
  scheduleDate,
  setScheduleDate,
  scheduleStart,
  setScheduleStart,
  scheduleEnd,
  setScheduleEnd,
  scheduleLoading,
  approvalLoading,
  scheduleResult,
  selectedOption,
  setSelectedOption,
  scheduleError,
  scheduleSuccess,
  onAnalyzeSchedule,
  onApproveSchedule,
  onDiscardSchedule,
}) {
  return (
    <div>
      <div className="schedule-header">
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <Calendar size={17} />
          <span>AI Schedule Assistant (Agent A2)</span>
        </span>
      </div>

      <p className="card-subtitle" style={{ marginBottom: 12 }}>
        Add an athlete commitment, detect overlapping events, and review
        proposed alternatives before approval.
      </p>

      <form onSubmit={onAnalyzeSchedule}>
        <div className={`form-grid ${compact ? "compact" : ""}`}>
          <div className="form-field">
            <label className="form-label" htmlFor={`athlete-${compact ? "m" : "d"}`}>
              Athlete
            </label>
            <select
              id={`athlete-${compact ? "m" : "d"}`}
              className="form-input"
              value={scheduleAthlete}
              onChange={(event) => setScheduleAthlete(event.target.value)}
              required
            >
              {athletes.map((athlete) => (
                <option key={athlete.id} value={athlete.id}>
                  {athlete.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor={`title-${compact ? "m" : "d"}`}>
              Commitment title
            </label>
            <input
              id={`title-${compact ? "m" : "d"}`}
              className="form-input"
              value={scheduleTitle}
              onChange={(event) => setScheduleTitle(event.target.value)}
              minLength={3}
              maxLength={120}
              required
            />
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor={`type-${compact ? "m" : "d"}`}>
              Event type
            </label>
            <select
              id={`type-${compact ? "m" : "d"}`}
              className="form-input"
              value={scheduleType}
              onChange={(event) => setScheduleType(event.target.value)}
            >
              <option>Academic</option>
              <option>Training</option>
              <option>Practice</option>
              <option>Travel</option>
              <option>Personal</option>
            </select>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor={`location-${compact ? "m" : "d"}`}>
              Location
            </label>
            <input
              id={`location-${compact ? "m" : "d"}`}
              className="form-input"
              value={scheduleLocation}
              onChange={(event) => setScheduleLocation(event.target.value)}
              maxLength={120}
              required
            />
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor={`date-${compact ? "m" : "d"}`}>
              Date
            </label>
            <input
              id={`date-${compact ? "m" : "d"}`}
              type="date"
              className="form-input"
              value={scheduleDate}
              onChange={(event) => setScheduleDate(event.target.value)}
              required
            />
          </div>

          <div className="form-time-pair">
            <div className="form-field">
              <label className="form-label" htmlFor={`start-${compact ? "m" : "d"}`}>
                Start time
              </label>
              <input
                id={`start-${compact ? "m" : "d"}`}
                type="time"
                className="form-input"
                value={scheduleStart}
                onChange={(event) => setScheduleStart(event.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor={`end-${compact ? "m" : "d"}`}>
                End time
              </label>
              <input
                id={`end-${compact ? "m" : "d"}`}
                type="time"
                className="form-input"
                value={scheduleEnd}
                onChange={(event) => setScheduleEnd(event.target.value)}
                required
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          className="btn btn-primary"
          disabled={scheduleLoading || athletes.length === 0}
          style={{
            width: "100%",
            marginTop: 14,
            padding: 10,
          }}
        >
          {scheduleLoading ? (
            <>
              <Loader2 size={14} className="spin" />
              Analyzing schedule...
            </>
          ) : (
            <>
              <Sparkles size={15} />
              Analyze Schedule &amp; Find Conflicts
            </>
          )}
        </button>
      </form>

      {scheduleLoading && (
        <div className="thinking-bar" role="status">
          <span className="thinking-dots" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span>Agent thinking &amp; querying MCP tools...</span>
        </div>
      )}

      {scheduleError && (
        <div className="hitl-box" role="alert" style={{ marginTop: 12 }}>
          <div className="hitl-header">
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <AlertTriangle size={15} />
              Schedule error
            </span>
          </div>
          <p style={{ margin: 0 }}>{scheduleError}</p>
        </div>
      )}

      {scheduleSuccess && (
        <div className="schedule-success-banner" role="status">
          <CheckCircle size={14} />
          <span>{scheduleSuccess}</span>
        </div>
      )}

      {scheduleResult && (
        <div className="proposal-card">
          <div className="proposal-header">
            <span>Schedule Analysis Result</span>
            <span
              className={`badge ${
                scheduleResult.has_conflicts ? "warn" : ""
              }`}
            >
              <span
                className={`status-dot ${
                  scheduleResult.has_conflicts ? "amber" : "green"
                }`}
                aria-hidden="true"
              />
              {scheduleResult.has_conflicts
                ? `${scheduleResult.conflicts.length} Conflict(s)`
                : "No Conflicts"}
            </span>
          </div>

          <p
            style={{
              fontSize: 12,
              color: "var(--text-secondary)",
              margin: "0 0 10px",
            }}
          >
            Athlete: <strong>{scheduleResult.athlete}</strong>
          </p>

          {scheduleResult.conflicts?.length > 0 && (
            <div className="conflict-list">
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: "#9a3412",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <AlertTriangle size={14} />
                Detected schedule conflicts
              </div>

              {scheduleResult.conflicts.map((conflict) => (
                <div key={conflict.id} className="conflict-item">
                  <strong>{conflict.title}</strong>
                  <div style={{ marginTop: 3 }}>
                    {formatTime(conflict.start_time)} –{" "}
                    {formatTime(conflict.end_time)}
                    {conflict.location ? ` • ${conflict.location}` : ""}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              marginBottom: 7,
              color: "var(--text-primary)",
            }}
          >
            Proposed time slots
          </div>

          {scheduleResult.alternatives?.map((option, index) => (
            <label
              key={`${option.start_time}-${option.end_time}-${index}`}
              className={`option-card ${
                selectedOption === index ? "selected" : ""
              }`}
            >
              <input
                type="radio"
                name={`schedule-option-${compact ? "mobile" : "desktop"}`}
                checked={selectedOption === index}
                onChange={() => setSelectedOption(index)}
                style={{ marginTop: 3 }}
              />

              <div>
                <div className="option-title">
                  {formatTime(option.start_time)} –{" "}
                  {formatTime(option.end_time)}
                </div>
                <div className="option-reason">{option.reason}</div>
              </div>
            </label>
          ))}

          <div className="proposal-meta">
            Suggestion source:{" "}
            <strong>
              {scheduleResult.provider === "gemini"
                ? `Gemini (${scheduleResult.model || "configured model"})`
                : scheduleResult.provider === "not_required"
                ? "Conflict check — requested time available"
                : "Deterministic fallback"}
            </strong>
            <br />
            No schedule change is made until you approve a proposal.
          </div>

          <div className="proposal-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={onApproveSchedule}
              disabled={
                approvalLoading || !scheduleResult.alternatives?.length
              }
            >
              {approvalLoading ? (
                <>
                  <Loader2 size={14} className="spin" />
                  Approving...
                </>
              ) : (
                <>
                  <CheckCircle size={14} />
                  Approve Selected Time
                </>
              )}
            </button>

            <button
              type="button"
              className="btn btn-outline"
              onClick={onDiscardSchedule}
              disabled={approvalLoading}
            >
              Discard
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [surface, setSurface] = useState(() =>
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 640px)").matches
      ? "mobile"
      : "desktop"
  );
  const [division, setDivision] = useState("DI");
  const [mobileTab, setMobileTab] = useState("athlete");

  const [initialLoading, setInitialLoading] = useState(true);
  const [apiError, setApiError] = useState("");

  const [data, setData] = useState({
    athletes: [],
    schedule: [],
    games: [],
    agent_logs: [],
  });

  // Per-action in-flight states
  const [loggingAthleteId, setLoggingAthleteId] = useState(null);
  const [hitlAthleteId, setHitlAthleteId] = useState(null);
  const [hitlDecision, setHitlDecision] = useState(null);
  const [assessingAthleteId, setAssessingAthleteId] = useState(null);
  const [repricingGameId, setRepricingGameId] = useState(null);
  const [bookingGameId, setBookingGameId] = useState(null);
  const [resetting, setResetting] = useState(false);

  // A1 Compliance assessment
  const [assessment, setAssessment] = useState(null);

  // A2 Schedule Assistant state
  const [scheduleAthlete, setScheduleAthlete] = useState("ath-3");
  const [scheduleTitle, setScheduleTitle] = useState(
    "Academic Support Session"
  );
  const [scheduleLocation, setScheduleLocation] = useState("Academic Hall");
  const [scheduleType, setScheduleType] = useState("Academic");
  const [scheduleDate, setScheduleDate] = useState(DEMO_DATE);
  const [scheduleStart, setScheduleStart] = useState("10:30");
  const [scheduleEnd, setScheduleEnd] = useState("11:30");

  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [approvalLoading, setApprovalLoading] = useState(false);

  const [scheduleResult, setScheduleResult] = useState(null);
  const [selectedOption, setSelectedOption] = useState(0);
  const [scheduleError, setScheduleError] = useState("");
  const [scheduleSuccess, setScheduleSuccess] = useState("");

  // A9 Fan Concierge chat state
  const [fanQuestion, setFanQuestion] = useState("");
  const [fanMessages, setFanMessages] = useState([]);
  const [fanLoading, setFanLoading] = useState(false);
  const chatThreadRef = useRef(null);

  // Toast notifications
  const [toasts, setToasts] = useState([]);
  const toastIdRef = useRef(0);
  const toastTimersRef = useRef({});

  const dismissToast = useCallback((id) => {
    if (toastTimersRef.current[id]) {
      clearTimeout(toastTimersRef.current[id]);
      delete toastTimersRef.current[id];
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (message, tone = "success") => {
      const id = toastIdRef.current + 1;
      toastIdRef.current = id;

      setToasts((prev) => [...prev, { id, message, tone }]);

      toastTimersRef.current[id] = setTimeout(() => {
        delete toastTimersRef.current[id];
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4000);
    },
    []
  );

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      Object.values(timers).forEach((timerId) => clearTimeout(timerId));
    };
  }, []);

  useEffect(() => {
    if (chatThreadRef.current) {
      chatThreadRef.current.scrollTop = chatThreadRef.current.scrollHeight;
    }
  }, [fanMessages, fanLoading]);

  // -------------------------------------------------------
  // DASHBOARD DATA
  // -------------------------------------------------------

  const fetchDashboard = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/api/dashboard`);
      const json = await readResponse(response);

      setData({
        athletes: json.athletes || [],
        schedule: json.schedule || [],
        games: json.games || [],
        agent_logs: json.agent_logs || [],
      });

      setApiError("");
    } catch (error) {
      console.error("Dashboard connection error:", error);
      setApiError(
        "Backend connection unavailable. Check that FastAPI is running on port 8000."
      );
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function initDashboard() {
      try {
        const response = await fetch(`${API_BASE}/api/dashboard`);
        const json = await readResponse(response);

        if (!active) return;

        setData({
          athletes: json.athletes || [],
          schedule: json.schedule || [],
          games: json.games || [],
          agent_logs: json.agent_logs || [],
        });
        setApiError("");
      } catch (error) {
        console.error("Dashboard connection error:", error);
        if (!active) return;
        setApiError(
          "Backend connection unavailable. Check that FastAPI is running on port 8000."
        );
      } finally {
        if (active) {
          setInitialLoading(false);
        }
      }
    }

    initDashboard();

    return () => {
      active = false;
    };
  }, []);

  // -------------------------------------------------------
  // A1 COMPLIANCE AGENT
  // -------------------------------------------------------

  const handleLogHours = async (athleteId) => {
    if (loggingAthleteId) return;
    setLoggingAthleteId(athleteId);

    try {
      const response = await fetch(
        `${API_BASE}/api/athletes/${athleteId}/log-hours`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ extra_hours: 3 }),
        }
      );

      await readResponse(response);
      pushToast("Practice hours logged");
      await fetchDashboard();
    } catch (error) {
      const message = error.message || "Failed to log practice hours.";
      setApiError(message);
      pushToast(message, "error");
    } finally {
      setLoggingAthleteId(null);
    }
  };

  const handleAssessCompliance = async (athleteId) => {
    if (assessingAthleteId) return;
    setAssessingAthleteId(athleteId);
    setAssessment(null);
    setApiError("");

    try {
      const response = await fetch(
        `${API_BASE}/api/agents/compliance/assess`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ athlete_id: athleteId }),
        }
      );

      const result = await readResponse(response);
      setAssessment(result);
      pushToast("A1 compliance assessment ready");
      await fetchDashboard();
    } catch (error) {
      const message = error.message || "Compliance assessment failed.";
      setApiError(message);
      pushToast(message, "error");
    } finally {
      setAssessingAthleteId(null);
    }
  };

  const handleHitl = async (athleteId, decision) => {
    if (hitlAthleteId) return;
    setHitlAthleteId(athleteId);
    setHitlDecision(decision);

    try {
      const response = await fetch(
        `${API_BASE}/api/athletes/${athleteId}/hitl`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision }),
        }
      );

      await readResponse(response);

      pushToast(
        decision === "approve"
          ? "Director waiver approved"
          : "Exception blocked & capped at 20h"
      );

      await fetchDashboard();
    } catch (error) {
      const message = error.message || "Failed to record HITL decision.";
      setApiError(message);
      pushToast(message, "error");
    } finally {
      setHitlAthleteId(null);
      setHitlDecision(null);
    }
  };

  // -------------------------------------------------------
  // A7 DYNAMIC YIELD & A9 FAN CONCIERGE / TICKETING
  // -------------------------------------------------------

  const handleReprice = async (gameId) => {
    if (repricingGameId) return;
    setRepricingGameId(gameId);

    try {
      const response = await fetch(
        `${API_BASE}/api/games/${gameId}/reprice`,
        { method: "POST" }
      );

      await readResponse(response);
      pushToast("A7 Dynamic Yield updated ticket price");
      await fetchDashboard();
    } catch (error) {
      const message = error.message || "Ticket repricing failed.";
      setApiError(message);
      pushToast(message, "error");
    } finally {
      setRepricingGameId(null);
    }
  };

  const handleBookTicket = async (gameId) => {
    if (bookingGameId) return;
    setBookingGameId(gameId);

    try {
      const response = await fetch(`${API_BASE}/api/games/${gameId}/book`, {
        method: "POST",
      });

      await readResponse(response);
      pushToast("Demo ticket booked");
      await fetchDashboard();
    } catch (error) {
      const message = error.message || "Ticket booking failed.";
      setApiError(message);
      pushToast(message, "error");
    } finally {
      setBookingGameId(null);
    }
  };

  const submitFanQuestion = async (rawMessage) => {
    const message = rawMessage.trim();
    if (!message || fanLoading) return;

    const userMsgId = `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setFanMessages((prev) => [
      ...prev,
      { id: userMsgId, role: "user", text: message },
    ]);
    setFanQuestion("");
    setFanLoading(true);
    setApiError("");

    try {
      const response = await fetch(`${API_BASE}/api/fan/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });

      const result = await readResponse(response);
      const aiMsgId = `ai-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setFanMessages((prev) => [
        ...prev,
        {
          id: aiMsgId,
          role: "ai",
          text: result.answer || "No response returned.",
          provider: result.provider,
          model: result.model,
          mode: result.mode,
          tools_executed: result.tools_executed || [],
        },
      ]);
    } catch (error) {
      const errMsg = error.message || "Fan Concierge request failed.";
      setApiError(errMsg);
      pushToast(errMsg, "error");
    } finally {
      setFanLoading(false);
    }
  };

  const handleFanAsk = async (event) => {
    event.preventDefault();
    await submitFanQuestion(fanQuestion);
  };

  const handleQuickPromptClick = async (promptText) => {
    if (fanLoading) return;
    setFanQuestion(promptText);
    await submitFanQuestion(promptText);
  };

  // -------------------------------------------------------
  // RESET DEMO
  // -------------------------------------------------------

  const handleReset = async () => {
    if (resetting) return;

    if (
      !window.confirm(
        "Reset the demonstration data to its baseline state?"
      )
    ) {
      return;
    }

    setResetting(true);

    try {
      const response = await fetch(`${API_BASE}/api/reset`, {
        method: "POST",
      });

      await readResponse(response);

      setAssessment(null);
      setScheduleResult(null);
      setScheduleError("");
      setScheduleSuccess("");
      setFanMessages([]);
      setFanQuestion("");
      pushToast("Demo state reset");

      await fetchDashboard();
    } catch (error) {
      const message = error.message || "Failed to reset demo state.";
      setApiError(message);
      pushToast(message, "error");
    } finally {
      setResetting(false);
    }
  };

  // -------------------------------------------------------
  // A2 SCHEDULE ASSISTANT — ANALYZE & APPROVE
  // -------------------------------------------------------

  const handleAnalyzeSchedule = async (event) => {
    event.preventDefault();
    if (scheduleLoading) return;

    setScheduleLoading(true);
    setScheduleError("");
    setScheduleSuccess("");
    setScheduleResult(null);
    setSelectedOption(0);

    try {
      const payload = {
        athlete_id: scheduleAthlete,
        title: scheduleTitle.trim(),
        location: scheduleLocation.trim(),
        event_type: scheduleType,
        date: scheduleDate,
        start_time: scheduleStart,
        end_time: scheduleEnd,
      };

      const response = await fetch(`${API_BASE}/api/schedule/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await readResponse(response);

      setScheduleResult(result);

      if (!result.alternatives || result.alternatives.length === 0) {
        setScheduleError(
          "No valid alternative time slots were found. Try a different time."
        );
      }

      await fetchDashboard();
    } catch (error) {
      const message = error.message || "Schedule analysis failed.";
      setScheduleError(message);
      pushToast(message, "error");
    } finally {
      setScheduleLoading(false);
    }
  };

  const handleApproveSchedule = async () => {
    if (approvalLoading) return;

    if (!scheduleResult?.proposal_id) {
      setScheduleError("Please analyze the schedule first.");
      return;
    }

    if (!scheduleResult.alternatives?.[selectedOption]) {
      setScheduleError("Please select a valid proposed time.");
      return;
    }

    setApprovalLoading(true);
    setScheduleError("");
    setScheduleSuccess("");

    try {
      const response = await fetch(`${API_BASE}/api/schedule/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          proposal_id: scheduleResult.proposal_id,
          option_index: selectedOption,
        }),
      });

      const result = await readResponse(response);

      setScheduleSuccess(
        result.message || "Commitment added to the demo schedule."
      );
      setScheduleResult(null);
      pushToast("Schedule slot confirmed");

      await fetchDashboard();
    } catch (error) {
      const message = error.message || "Schedule approval failed.";
      setScheduleError(message);
      pushToast(message, "error");
    } finally {
      setApprovalLoading(false);
    }
  };

  const handleDiscardSchedule = () => {
    setScheduleResult(null);
    setScheduleError("");
    setScheduleSuccess("Proposal discarded. No schedule changes were made.");
  };

  const scheduleAssistantProps = {
    athletes: data.athletes,
    scheduleAthlete,
    setScheduleAthlete,
    scheduleTitle,
    setScheduleTitle,
    scheduleLocation,
    setScheduleLocation,
    scheduleType,
    setScheduleType,
    scheduleDate,
    setScheduleDate,
    scheduleStart,
    setScheduleStart,
    scheduleEnd,
    setScheduleEnd,
    scheduleLoading,
    approvalLoading,
    scheduleResult,
    selectedOption,
    setSelectedOption,
    scheduleError,
    scheduleSuccess,
    onAnalyzeSchedule: handleAnalyzeSchedule,
    onApproveSchedule: handleApproveSchedule,
    onDiscardSchedule: handleDiscardSchedule,
  };

  // -------------------------------------------------------
  // MAIN APPLICATION
  // -------------------------------------------------------

  return (
    <div>
      {/* TOAST NOTIFICATION STACK */}
      {toasts.length > 0 && (
        <div className="toast-stack" aria-live="polite">
          {toasts.map((toast) => (
            <div key={toast.id} className={`toast ${toast.tone}`}>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                {toast.tone === "error" ? (
                  <AlertTriangle size={16} />
                ) : (
                  <CheckCircle size={16} />
                )}
                <span>{toast.message}</span>
              </span>

              <button
                type="button"
                className="toast-close"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* STICKY HEADER */}
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-mark">
              <ShieldCheck size={16} />
            </div>
            <span className="brand-title">Collegiate Athletics</span>
            <span className="api-status">
              <span
                className={`status-dot ${
                  initialLoading ? "amber" : apiError ? "red" : "green pulse"
                }`}
                aria-hidden="true"
              />
              {initialLoading
                ? "Connecting..."
                : apiError
                ? "API Offline"
                : "API Connected"}
            </span>
          </div>

          <div className="controls">
            <div className="segmented" role="group" aria-label="Division mode">
              <button
                type="button"
                className={`segmented-btn ${
                  division === "DI" ? "active" : ""
                }`}
                onClick={() => setDivision("DI")}
              >
                DI Enterprise
              </button>

              <button
                type="button"
                className={`segmented-btn ${
                  division === "DIII" ? "active" : ""
                }`}
                onClick={() => setDivision("DIII")}
              >
                DII/III Turnkey
              </button>
            </div>

            <div className="segmented" role="group" aria-label="Surface mode">
              <button
                type="button"
                className={`segmented-btn ${
                  surface === "desktop" ? "active" : ""
                }`}
                onClick={() => setSurface("desktop")}
              >
                <Monitor size={14} />
                Desktop
              </button>

              <button
                type="button"
                className={`segmented-btn ${
                  surface === "mobile" ? "active" : ""
                }`}
                onClick={() => setSurface("mobile")}
              >
                <Smartphone size={14} />
                Mobile
              </button>
            </div>

            <button
              type="button"
              className="btn-reset"
              onClick={handleReset}
              disabled={resetting}
            >
              {resetting ? (
                <>
                  <Loader2 size={13} className="spin" />
                  Resetting...
                </>
              ) : (
                <>
                  <RotateCcw size={13} />
                  Reset
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTAINER */}
      <main
        className={
          surface === "mobile" ? "container container--mobile" : "container"
        }
      >
        {apiError && (
          <div
            className="hitl-box"
            role="alert"
            style={{ marginTop: 0, marginBottom: 16 }}
          >
            <div className="hitl-header">
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <AlertTriangle size={15} />
                API Connection Notice
              </span>
            </div>
            <p style={{ margin: "4px 0 0" }}>{apiError}</p>
          </div>
        )}

        {surface === "desktop" ? (
          /* ===============================================
             EXECUTIVE DESKTOP COMMAND SUITE
          =============================================== */
          <div>
            {/* UNIFIED KPI + AGENT SUMMARY STRIP */}
            <div className="summary-strip">
              <div className="summary-metrics">
                <div className="summary-metric">
                  <span className="summary-metric-label">Annual SaaS</span>
                  <span className="summary-metric-value">
                    {division === "DI" ? "$145,000 / yr" : "$18,500 / yr"}
                  </span>
                </div>

                <span className="summary-divider" aria-hidden="true" />

                <div className="summary-metric">
                  <span className="summary-metric-label">Athletes</span>
                  <span className="summary-metric-value">
                    {initialLoading ? "—" : data.athletes.length}
                  </span>
                </div>

                <span className="summary-divider" aria-hidden="true" />

                <div className="summary-metric">
                  <span className="summary-metric-label">Games</span>
                  <span className="summary-metric-value">
                    {initialLoading ? "—" : data.games.length}
                  </span>
                </div>
              </div>

              <div className="summary-agents">
                {ACTIVE_AGENTS.map((agent) => (
                  <div key={agent.id} className="agent-pill">
                    <span
                      className="status-dot green pulse"
                      aria-hidden="true"
                    />
                    <span>{agent.name}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="desktop-grid">
              {/* LEFT STACK: A1 COMPLIANCE + ACTIVITY LOG */}
              <div className="desktop-stack">
                <div className="card">
                  <div className="card-header">
                    <div>
                      <h2 className="card-title">
                        <ShieldCheck size={17} />
                        Agent A1: Compliance &amp; Eligibility
                      </h2>
                      <p className="card-subtitle">
                        Weekly CARA tracking, eligibility checks, and director
                        HITL waiver controls.
                      </p>
                    </div>
                  </div>

                  {initialLoading && data.athletes.length === 0 ? (
                    <div className="empty-state">
                      <Loader2
                        size={16}
                        className="spin"
                        style={{ verticalAlign: "middle", marginRight: 8 }}
                      />
                      Loading athlete compliance records...
                    </div>
                  ) : data.athletes.length === 0 ? (
                    <div className="empty-state">
                      No athlete records available.
                    </div>
                  ) : (
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Athlete</th>
                            <th>Sport</th>
                            <th>GPA</th>
                            <th>Weekly CARA</th>
                            {division === "DI" && <th>NIL Status</th>}
                            <th>Status</th>
                            <th>Action</th>
                          </tr>
                        </thead>

                        <tbody>
                          {data.athletes.map((athlete) => {
                            const isLogging = loggingAthleteId === athlete.id;
                            const isAssessing =
                              assessingAthleteId === athlete.id;
                            const caraPct = Math.min(
                              100,
                              (athlete.cara_hours / 20) * 100
                            );
                            const caraTone =
                              athlete.cara_hours >= 20
                                ? "danger"
                                : athlete.cara_hours >= 17
                                ? "warn"
                                : "safe";
                            const isHitlPending =
                              athlete.status === "HITL Pending";
                            const isRestricted =
                              athlete.status.includes("Restricted");

                            return (
                              <tr key={athlete.id}>
                                <td className="athlete-name">{athlete.name}</td>
                                <td>{athlete.sport}</td>
                                <td>{athlete.gpa}</td>
                                <td>
                                  <div className="cara-cell">
                                    <div className="cara-meta">
                                      <span>
                                        <strong>{athlete.cara_hours}</strong> /
                                        20h
                                      </span>
                                    </div>
                                    <div className="cara-track">
                                      <div
                                        className={`cara-fill ${caraTone}`}
                                        style={{ width: `${caraPct}%` }}
                                      />
                                    </div>
                                  </div>
                                </td>

                                {division === "DI" && (
                                  <td>
                                    <span className="badge">
                                      <span
                                        className="status-dot green"
                                        aria-hidden="true"
                                      />
                                      NIL Verified
                                    </span>
                                  </td>
                                )}

                                <td>
                                  <span
                                    className={`badge ${
                                      isHitlPending
                                        ? "warn"
                                        : isRestricted
                                        ? "danger"
                                        : ""
                                    }`}
                                  >
                                    <span
                                      className={`status-dot ${
                                        isHitlPending
                                          ? "amber pulse"
                                          : isRestricted
                                          ? "red"
                                          : "green"
                                      }`}
                                      aria-hidden="true"
                                    />
                                    {athlete.status}
                                  </span>
                                </td>

                                <td>
                                  <div className="action-row">
                                    <button
                                      type="button"
                                      className="btn btn-outline btn-sm"
                                      onClick={() => handleLogHours(athlete.id)}
                                      disabled={isLogging}
                                    >
                                      {isLogging ? (
                                        <>
                                          <Loader2
                                            size={13}
                                            className="spin"
                                          />
                                          Logging...
                                        </>
                                      ) : (
                                        "+3 Hrs"
                                      )}
                                    </button>

                                    <button
                                      type="button"
                                      className="btn btn-primary btn-sm"
                                      onClick={() =>
                                        handleAssessCompliance(athlete.id)
                                      }
                                      disabled={assessingAthleteId !== null}
                                    >
                                      {isAssessing ? (
                                        <>
                                          <Loader2
                                            size={13}
                                            className="spin"
                                          />
                                          Assessing...
                                        </>
                                      ) : (
                                        <>
                                          <Sparkles size={12} />
                                          AI Assess
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {assessingAthleteId && (
                    <div className="thinking-bar" role="status">
                      <span className="thinking-dots" aria-hidden="true">
                        <span />
                        <span />
                        <span />
                      </span>
                      <span>Agent thinking &amp; querying MCP tools...</span>
                    </div>
                  )}

                  {assessment && (
                    <div className="assessment-panel">
                      <div className="assessment-heading">
                        <span>
                          AI Compliance Assessment — {assessment.athlete?.name}
                        </span>
                        <span
                          className={`badge ${
                            assessment.risk_level === "high"
                              ? "danger"
                              : assessment.risk_level === "watch"
                              ? "warn"
                              : ""
                          }`}
                        >
                          <span
                            className={`status-dot ${
                              assessment.risk_level === "high"
                                ? "red"
                                : assessment.risk_level === "watch"
                                ? "amber"
                                : "green"
                            }`}
                            aria-hidden="true"
                          />
                          {assessment.risk_level?.toUpperCase()} RISK
                        </span>
                      </div>

                      <p>{assessment.assessment}</p>

                      <p>
                        <strong>Recommendation:</strong>{" "}
                        {assessment.recommendation}
                      </p>

                      <small>
                        Provider: {assessment.provider}
                        {assessment.model ? ` • ${assessment.model}` : ""}.
                        Human review remains required for consequential
                        decisions.
                      </small>
                    </div>
                  )}

                  {/* A1 HUMAN-IN-THE-LOOP APPROVAL */}
                  {data.athletes
                    .filter((athlete) => athlete.ai_alert)
                    .map((athlete) => {
                      const isHitlBusy = hitlAthleteId === athlete.id;
                      const isApproving =
                        isHitlBusy && hitlDecision === "approve";
                      const isBlocking = isHitlBusy && hitlDecision === "block";

                      return (
                        <div key={athlete.id} className="hitl-box">
                          <div className="hitl-header">
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 6,
                              }}
                            >
                              <AlertTriangle size={15} />
                              Agent A1 Alert — {athlete.name}
                            </span>
                            <span className="badge warn">
                              <span
                                className="status-dot amber pulse"
                                aria-hidden="true"
                              />
                              Director HITL Required
                            </span>
                          </div>

                          <p style={{ margin: "6px 0 0" }}>
                            {athlete.ai_alert}
                          </p>

                          <div className="hitl-actions">
                            <button
                              type="button"
                              className="btn btn-hitl-approve"
                              onClick={() => handleHitl(athlete.id, "approve")}
                              disabled={isHitlBusy}
                            >
                              {isApproving ? (
                                <>
                                  <Loader2 size={14} className="spin" />
                                  Approving...
                                </>
                              ) : (
                                <>
                                  <CheckCircle size={14} />
                                  Approve Waiver
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              className="btn btn-hitl-block"
                              onClick={() => handleHitl(athlete.id, "block")}
                              disabled={isHitlBusy}
                            >
                              {isBlocking ? (
                                <>
                                  <Loader2 size={14} className="spin" />
                                  Blocking...
                                </>
                              ) : (
                                <>
                                  <XCircle size={14} />
                                  Block &amp; Cap at 20h
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>

                {/* AGENT ACTIVITY & EXECUTION LOG */}
                <div className="card">
                  <div className="card-header">
                    <div>
                      <h2 className="card-title">
                        <Cpu size={17} />
                        Agent Activity &amp; Execution Log
                      </h2>
                      <p className="card-subtitle">
                        Audit trail across compliance, scheduling, pricing, and
                        fan concierge agents.
                      </p>
                    </div>
                  </div>

                  <div className="log-list">
                    {data.agent_logs.length === 0 ? (
                      <div className="empty-state">
                        No agent activity recorded yet.
                      </div>
                    ) : (
                      data.agent_logs.map((log, index) => (
                        <div key={`${log.time}-${index}`} className="log-item">
                          <div className="log-meta">
                            <span className="log-agent">{log.agent}</span>
                            <span className="log-time">{log.time}</span>
                          </div>
                          <div>{log.action}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* RIGHT STACK: A2 SCHEDULE */}
              <div className="desktop-stack">
                <div className="card">
                  <ScheduleAssistant {...scheduleAssistantProps} />
                </div>
              </div>
            </div>

            <footer className="quiet-footer">
              Demo environment · Illustrative compliance, scheduling, and
              ticketing data only.
            </footer>
          </div>
        ) : (
          /* ===============================================
             REFINED MOBILE SUPER APP SHELL
          =============================================== */
          <div className="mobile-wrapper">
            <div className="phone-frame">
              <div className="phone-statusbar">
                <span>9:41</span>
                <div className="phone-notch" aria-hidden="true" />
                <span>
                  <Signal size={12} />
                  <Wifi size={12} />
                  <Battery size={13} />
                </span>
              </div>

              <div className="phone-header">
                <div className="phone-title">Wildcats Athletics</div>
                <span className="phone-division-badge">
                  {division === "DI" ? "DI Enterprise" : "DII/III Turnkey"}
                </span>
              </div>

              <div className="phone-body">
                {mobileTab === "athlete" ? (
                  /* ATHLETE HUB + A2 */
                  <div>
                    <div className="mini-section-title">
                      <span>Today&apos;s Team Schedule</span>
                    </div>

                    {data.schedule.length === 0 ? (
                      <div className="empty-state" style={{ marginBottom: 12 }}>
                        No scheduled events for today.
                      </div>
                    ) : (
                      data.schedule.map((item) => (
                        <div key={item.id} className="mini-card">
                          <div className="mini-schedule-row">
                            <span>
                              {item.start_time
                                ? `${formatTime(item.start_time)} – ${formatTime(
                                    item.end_time
                                  )}`
                                : item.time}
                            </span>

                            <span className="badge">{item.type}</span>
                          </div>

                          <div
                            style={{
                              fontWeight: 600,
                              fontSize: 13.5,
                              color: "var(--text-primary)",
                            }}
                          >
                            {item.title}
                          </div>

                          <div
                            style={{
                              fontSize: 12,
                              color: "var(--text-secondary)",
                              marginTop: 4,
                              display: "flex",
                              alignItems: "center",
                              gap: 4,
                            }}
                          >
                            <MapPin size={12} />
                            <span>{item.location}</span>
                          </div>
                        </div>
                      ))
                    )}

                    <div className="mini-card" style={{ marginTop: 12 }}>
                      <ScheduleAssistant compact {...scheduleAssistantProps} />
                    </div>
                  </div>
                ) : (
                  /* A9 FAN CONCIERGE & TICKETING */
                  <div>
                    <div className="concierge-card">
                      <div className="concierge-header">
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                          }}
                        >
                          <Sparkles size={15} />
                          <span>AI Fan Concierge</span>
                        </span>
                        <span className="badge">Agent A9</span>
                      </div>

                      <p className="concierge-subtitle">
                        Ask about upcoming games, ticket prices, seat
                        availability, or the team schedule.
                      </p>

                      <div className="prompt-chips">
                        {FAN_QUICK_PROMPTS.map((prompt) => (
                          <button
                            key={prompt}
                            type="button"
                            className="prompt-chip"
                            disabled={fanLoading}
                            onClick={() => handleQuickPromptClick(prompt)}
                          >
                            {prompt}
                          </button>
                        ))}
                      </div>

                      <div className="chat-thread" ref={chatThreadRef}>
                        {fanMessages.length === 0 && !fanLoading && (
                          <div className="chat-empty">
                            Tap a quick prompt above or ask a question below to
                            chat with Agent A9.
                          </div>
                        )}

                        {fanMessages.map((msg) => (
                          <div
                            key={msg.id}
                            className={`chat-row ${msg.role}`}
                          >
                            <div className={`chat-bubble ${msg.role}`}>
                              <div>{msg.text}</div>

                              {msg.role === "ai" && (
                                <div className="chat-meta">
                                  {msg.tools_executed?.length > 0 ? (
                                    <>
                                      <span className="mcp-badge">
                                        <Sparkles size={10} />
                                        Powered by Gemini + MCP
                                      </span>
                                      <span>
                                        Tools: {msg.tools_executed.join(", ")}
                                      </span>
                                    </>
                                  ) : (
                                    <span className="mcp-badge">
                                      {msg.provider || "fallback"}
                                      {msg.mode ? ` • ${msg.mode}` : ""}
                                    </span>
                                  )}
                                  {msg.model && <span>{msg.model}</span>}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}

                        {fanLoading && (
                          <div
                            className="thinking-bar"
                            role="status"
                            style={{ marginTop: 4 }}
                          >
                            <span className="thinking-dots" aria-hidden="true">
                              <span />
                              <span />
                              <span />
                            </span>
                            <span>
                              Agent thinking &amp; querying MCP tools...
                            </span>
                          </div>
                        )}
                      </div>

                      <form className="chat-form" onSubmit={handleFanAsk}>
                        <input
                          type="text"
                          className="chat-input"
                          value={fanQuestion}
                          onChange={(event) =>
                            setFanQuestion(event.target.value)
                          }
                          placeholder="Ask about games or tickets..."
                          maxLength={1000}
                          required
                        />

                        <button
                          type="submit"
                          className="chat-send-btn"
                          disabled={fanLoading || !fanQuestion.trim()}
                          aria-label="Send message"
                        >
                          {fanLoading ? (
                            <Loader2 size={14} className="spin" />
                          ) : (
                            <Send size={14} />
                          )}
                          <span>{fanLoading ? "Sending" : "Send"}</span>
                        </button>
                      </form>
                    </div>

                    <div className="mini-section-title">
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <Ticket size={14} />
                        Upcoming Games &amp; Ticketing
                      </span>
                    </div>

                    {data.games.map((game) => {
                      const isBooking = bookingGameId === game.id;
                      const isRepricing = repricingGameId === game.id;

                      return (
                        <div key={game.id} className="mini-game-card">
                          <div className="mini-game-header">
                            <span>{game.matchup}</span>
                            <span className="badge">
                              <span
                                className="status-dot green"
                                aria-hidden="true"
                              />
                              {game.seats_left} seats left
                            </span>
                          </div>

                          <div className="mini-game-meta">
                            <span>
                              {game.date} • {game.venue}
                            </span>
                          </div>

                          <div className="mini-game-footer">
                            <span className="mini-game-price">
                              ${game.current_price}
                            </span>
                          </div>

                          <div className="mini-game-actions">
                            <button
                              type="button"
                              className="btn btn-primary"
                              onClick={() => handleBookTicket(game.id)}
                              disabled={isBooking}
                            >
                              {isBooking ? (
                                <>
                                  <Loader2 size={14} className="spin" />
                                  Booking...
                                </>
                              ) : (
                                "Book Demo Ticket"
                              )}
                            </button>

                            {division === "DI" && (
                              <button
                                type="button"
                                className="btn btn-outline"
                                onClick={() => handleReprice(game.id)}
                                disabled={isRepricing}
                              >
                                {isRepricing ? (
                                  <>
                                    <Loader2 size={14} className="spin" />
                                    Pricing...
                                  </>
                                ) : (
                                  <>
                                    <TrendingUp size={14} />
                                    AI Price
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="phone-bottom-nav">
                <button
                  type="button"
                  className={`phone-nav-btn ${
                    mobileTab === "athlete" ? "active" : ""
                  }`}
                  onClick={() => setMobileTab("athlete")}
                >
                  <Calendar size={17} />
                  <span>Athlete Hub</span>
                </button>

                <button
                  type="button"
                  className={`phone-nav-btn ${
                    mobileTab === "fan" ? "active" : ""
                  }`}
                  onClick={() => setMobileTab("fan")}
                >
                  <MessageSquare size={17} />
                  <span>Fan Concierge</span>
                </button>
              </div>

              <div className="phone-home-indicator" aria-hidden="true" />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
