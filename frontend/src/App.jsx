import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle,
  ChevronDown,
  ChevronRight,
  Columns2,
  Inbox,
  LayoutDashboard,
  Layers,
  Loader2,
  MessageSquare,
  Monitor,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Ticket,
  TrendingUp,
  XCircle,
} from "lucide-react";
import "./App.css";
import { ActivityTraceView } from "./components/ActivityTraceView.jsx";
import { CommandPalette } from "./components/CommandPalette.jsx";
import { MobileSuperApp } from "./components/MobileSuperApp.jsx";
import { ScheduleAssistant } from "./components/ScheduleAssistant.jsx";
import { Sidebar } from "./components/Sidebar.jsx";
import {
  CardProgressBar,
  ConfirmModal,
  EmptyState,
  InfoTip,
  RollingNumber,
  StatusText,
  ThinkingBar,
  ToastStack,
} from "./components/ui.jsx";
import {
  cleanTraceSummary,
  formatApprovalSummary,
  formatAthleteStatus,
  formatConsistentClock,
  formatProviderLabel,
  formatShortDate,
  formatTime,
  getInitials,
  getScheduleItemInterval,
  intervalsOverlap,
  parseTimeToMinutes,
  readResponse,
} from "./utils/formatters.js";

const API_BASE =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

const DEMO_DATE = "2026-12-14";
const TRACE_STORAGE_KEY = "wildcats_trace_history_v1";

const FAN_QUICK_PROMPTS = [
  "Upcoming games & ticket prices?",
  "Show me the team schedule",
  "Which games have seats left?",
];

const VIEW_TITLES = {
  approvals: "Today",
  compliance: "Compliance",
  scheduling: "Scheduling",
  ticketing: "Ticketing",
  activity: "Activity & trace",
};

const APPROVAL_CATEGORIES = {
  A1: "Compliance",
  A2: "Scheduling",
  A7: "Pricing",
};

export default function App() {
  const [surface, setSurface] = useState(() =>
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 640px)").matches
      ? "mobile"
      : "desktop"
  );
  const [activeView, setActiveView] = useState("approvals");
  const [approvalFilter, setApprovalFilter] = useState("all");
  const [division, setDivision] = useState("DI");
  const [mobileTab, setMobileTab] = useState("athlete");
  const [activeRoadmapApp, setActiveRoadmapApp] = useState(null);
  const [showMobileCompliance, setShowMobileCompliance] = useState(false);
  const [demoMenuOpen, setDemoMenuOpen] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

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
  const [assessingAthleteId, setAssessingAthleteId] = useState(null);
  const [repricingGameId, setRepricingGameId] = useState(null);
  const [bookingGameId, setBookingGameId] = useState(null);
  const [resetting, setResetting] = useState(false);
  const [processingApprovalId, setProcessingApprovalId] = useState(null);
  const [resolvingApprovals, setResolvingApprovals] = useState({});
  const [runningScenario, setRunningScenario] = useState(null);
  const [completedScenarios, setCompletedScenarios] = useState({
    limit: false,
    clash: false,
    surge: false,
  });

  // Cross-surface live sync state
  const [phoneBanner, setPhoneBanner] = useState(null);
  const [highlightedGameId, setHighlightedGameId] = useState(null);
  const [highlightedScheduleId, setHighlightedScheduleId] = useState(null);
  const [highlightedAthleteId, setHighlightedAthleteId] = useState(null);
  const syncTimersRef = useRef({});

  // Unified approvals queue & trace history
  const [approvals, setApprovals] = useState({
    count: 0,
    counts: { A1: 0, A2: 0, A7: 0 },
    approvals: [],
  });
  const [dismissedApprovalIds, setDismissedApprovalIds] = useState([]);
  const [traceHistory, setTraceHistory] = useState(() => {
    try {
      const raw = window.localStorage.getItem(TRACE_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
    } catch {
      return [];
    }
  });
  const traceIdCounterRef = useRef(0);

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
  const [hoveredScheduleOption, setHoveredScheduleOption] = useState(null);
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

  const pushToast = useCallback((message, tone = "success") => {
    const id = toastIdRef.current + 1;
    toastIdRef.current = id;

    setToasts((prev) => [...prev, { id, message, tone }]);

    toastTimersRef.current[id] = setTimeout(() => {
      delete toastTimersRef.current[id];
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4000);
  }, []);

  const recordTrace = useCallback((trace) => {
    if (!trace || !trace.agent) return;
    const id = `trace-${Date.now()}-${traceIdCounterRef.current + 1}`;
    traceIdCounterRef.current += 1;
    const timestamp = formatConsistentClock(
      new Date().toTimeString().slice(0, 8)
    );
    setTraceHistory((prev) =>
      [{ id, timestamp, ...trace }, ...prev].slice(0, 12)
    );
  }, []);

  const triggerFlash = useCallback((key, setter, value, durationMs = 1500) => {
    if (syncTimersRef.current[key]) {
      clearTimeout(syncTimersRef.current[key]);
    }
    setter(value);
    syncTimersRef.current[key] = setTimeout(() => {
      delete syncTimersRef.current[key];
      setter(null);
    }, durationMs);
  }, []);

  const showPhoneBanner = useCallback(
    ({ title, body, targetTab, showCompliance = false }) => {
      triggerFlash(
        "banner",
        setPhoneBanner,
        {
          id: `banner-${Date.now()}`,
          title,
          body,
          targetTab,
          showCompliance,
        },
        3200
      );
    },
    [triggerFlash]
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(
        TRACE_STORAGE_KEY,
        JSON.stringify(traceHistory)
      );
    } catch {
      // Ignore storage quota or private browsing errors.
    }
  }, [traceHistory]);

  useEffect(() => {
    const timers = toastTimersRef.current;
    const syncTimers = syncTimersRef.current;
    return () => {
      Object.values(timers).forEach((timerId) => clearTimeout(timerId));
      Object.values(syncTimers).forEach((timerId) => clearTimeout(timerId));
    };
  }, []);

  useEffect(() => {
    const handleGlobalKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, []);

  useEffect(() => {
    if (chatThreadRef.current) {
      chatThreadRef.current.scrollTop = chatThreadRef.current.scrollHeight;
    }
  }, [fanMessages, fanLoading]);

  const fetchDashboard = useCallback(async () => {
    try {
      const [dashResp, approvalsResp] = await Promise.all([
        fetch(`${API_BASE}/api/dashboard`),
        fetch(`${API_BASE}/api/approvals`),
      ]);
      const json = await readResponse(dashResp);
      const approvalsJson = approvalsResp.ok
        ? await approvalsResp.json().catch(() => null)
        : null;

      setData({
        athletes: json.athletes || [],
        schedule: json.schedule || [],
        games: json.games || [],
        agent_logs: json.agent_logs || [],
      });

      if (approvalsJson && Array.isArray(approvalsJson.approvals)) {
        setApprovals({
          count: approvalsJson.count ?? approvalsJson.approvals.length,
          counts: approvalsJson.counts || { A1: 0, A2: 0, A7: 0 },
          approvals: approvalsJson.approvals,
        });
      }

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
        const [dashResp, approvalsResp] = await Promise.all([
          fetch(`${API_BASE}/api/dashboard`),
          fetch(`${API_BASE}/api/approvals`),
        ]);
        const json = await readResponse(dashResp);
        const approvalsJson = approvalsResp.ok
          ? await approvalsResp.json().catch(() => null)
          : null;

        if (!active) return;

        setData({
          athletes: json.athletes || [],
          schedule: json.schedule || [],
          games: json.games || [],
          agent_logs: json.agent_logs || [],
        });

        if (approvalsJson && Array.isArray(approvalsJson.approvals)) {
          setApprovals({
            count: approvalsJson.count ?? approvalsJson.approvals.length,
            counts: approvalsJson.counts || { A1: 0, A2: 0, A7: 0 },
            approvals: approvalsJson.approvals,
          });
        }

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

      const result = await readResponse(response);
      recordTrace(result.trace);
      triggerFlash("athlete", setHighlightedAthleteId, athleteId, 1600);
      pushToast(
        result.status === "HITL Pending"
          ? "Weekly practice limit reached — added to Today"
          : "Practice hours logged"
      );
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
      recordTrace(result.trace);
      pushToast("Compliance assessment ready");
      await fetchDashboard();
    } catch (error) {
      const message = error.message || "Compliance assessment failed.";
      setApiError(message);
      pushToast(message, "error");
    } finally {
      setAssessingAthleteId(null);
    }
  };

  const handleHitl = async (athleteId, decision, { deferRefresh = false } = {}) => {
    try {
      const response = await fetch(
        `${API_BASE}/api/athletes/${athleteId}/hitl`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision }),
        }
      );

      const updated = await readResponse(response);
      const athleteName =
        updated?.name ||
        data.athletes.find((a) => a.id === athleteId)?.name ||
        "Athlete";
      triggerFlash("athlete", setHighlightedAthleteId, athleteId, 1600);
      showPhoneBanner({
        title: "Athletics OS",
        body:
          decision === "approve"
            ? `Compliance approved: ${athleteName}`
            : `Practice cap enforced: ${athleteName} set to 20h`,
        targetTab: "launcher",
        showCompliance: true,
      });
      pushToast(
        decision === "approve"
          ? "Director waiver approved"
          : "Exception blocked & capped at 20h"
      );
      if (!deferRefresh) {
        await fetchDashboard();
      }
      return true;
    } catch (error) {
      const message = error.message || "Failed to record decision.";
      setApiError(message);
      pushToast(message, "error");
      return false;
    }
  };

  const handleReprice = async (gameId) => {
    if (repricingGameId) return;
    setRepricingGameId(gameId);

    try {
      const response = await fetch(
        `${API_BASE}/api/games/${gameId}/reprice`,
        { method: "POST" }
      );

      const result = await readResponse(response);
      recordTrace(result.trace);
      pushToast(
        `Smart price proposed ($${result.current_price} to $${result.proposed_price}) — review on Today`
      );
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
      triggerFlash("game", setHighlightedGameId, gameId, 1400);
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
      recordTrace(result.trace);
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

  const handleConfirmReset = async () => {
    if (resetting) return;
    setResetting(true);

    try {
      const response = await fetch(`${API_BASE}/api/reset`, {
        method: "POST",
      });

      await readResponse(response);

      setAssessment(null);
      setDismissedApprovalIds([]);
      setResolvingApprovals({});
      setApprovalFilter("all");
      setTraceHistory([]);
      setCompletedScenarios({ limit: false, clash: false, surge: false });
      Object.values(syncTimersRef.current).forEach((timerId) =>
        clearTimeout(timerId)
      );
      syncTimersRef.current = {};
      setPhoneBanner(null);
      setHighlightedGameId(null);
      setHighlightedScheduleId(null);
      setHighlightedAthleteId(null);
      try {
        window.localStorage.removeItem(TRACE_STORAGE_KEY);
      } catch {
        // Ignore storage errors.
      }
      setActiveRoadmapApp(null);
      setShowMobileCompliance(false);
      setScheduleResult(null);
      setHoveredScheduleOption(null);
      setScheduleError("");
      setScheduleSuccess("");
      setFanMessages([]);
      setFanQuestion("");
      setResetModalOpen(false);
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

  const handleAnalyzeSchedule = async (event) => {
    event.preventDefault();
    if (scheduleLoading) return;

    setScheduleLoading(true);
    setScheduleError("");
    setScheduleSuccess("");
    setScheduleResult(null);
    setHoveredScheduleOption(null);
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
      recordTrace(result.trace);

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
      setHoveredScheduleOption(null);
      if (result.schedule_item?.id) {
        triggerFlash(
          "schedule",
          setHighlightedScheduleId,
          result.schedule_item.id,
          1800
        );
      }
      showPhoneBanner({
        title: "Athletics OS",
        body: `Schedule updated: ${
          result.schedule_item?.title || scheduleTitle.trim() || "Commitment"
        } confirmed`,
        targetTab: "athlete",
      });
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
    setHoveredScheduleOption(null);
    setScheduleError("");
    setScheduleSuccess("Proposal discarded. No schedule changes were made.");
  };

  const handleBannerClick = (banner) => {
    if (syncTimersRef.current.banner) {
      clearTimeout(syncTimersRef.current.banner);
      delete syncTimersRef.current.banner;
    }
    setPhoneBanner(null);
    setActiveRoadmapApp(null);
    if (banner?.showCompliance) {
      setMobileTab("launcher");
      setShowMobileCompliance(true);
    } else {
      setShowMobileCompliance(false);
      if (banner?.targetTab) {
        setMobileTab(banner.targetTab);
      }
    }
  };

  const visibleApprovals = approvals.approvals.filter(
    (item) => !dismissedApprovalIds.includes(item.id)
  );

  const effectiveApprovalFilter =
    visibleApprovals.length >= 5 ? approvalFilter : "all";

  const filteredApprovals =
    effectiveApprovalFilter === "all"
      ? visibleApprovals
      : visibleApprovals.filter(
          (item) => item.agent === effectiveApprovalFilter
        );

  const handleInboxDecision = async (item, decision) => {
    if (processingApprovalId) return;
    setProcessingApprovalId(item.id);

    const animateCollapse = async (afterCollapse) => {
      setResolvingApprovals((prev) => ({
        ...prev,
        [item.id]: { decision, collapsing: false },
      }));
      await new Promise((resolve) => setTimeout(resolve, 250));
      setResolvingApprovals((prev) => ({
        ...prev,
        [item.id]: { decision, collapsing: true },
      }));
      await new Promise((resolve) => setTimeout(resolve, 240));
      await afterCollapse();
      setResolvingApprovals((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    };

    try {
      if (item.agent === "A1") {
        const ok = await handleHitl(
          item.target_id,
          decision === "approve" ? "approve" : "block",
          { deferRefresh: true }
        );
        if (ok) {
          await animateCollapse(fetchDashboard);
        }
        return;
      }

      if (item.agent === "A2") {
        if (decision === "approve") {
          const response = await fetch(`${API_BASE}/api/schedule/approve`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ proposal_id: item.id, option_index: 0 }),
          });
          const resJson = await readResponse(response);
          if (scheduleResult?.proposal_id === item.id) {
            setScheduleResult(null);
            setHoveredScheduleOption(null);
            setScheduleSuccess("Commitment added to the demo schedule.");
          }
          if (resJson.schedule_item?.id) {
            triggerFlash(
              "schedule",
              setHighlightedScheduleId,
              resJson.schedule_item.id,
              1800
            );
          }
          showPhoneBanner({
            title: "Athletics OS",
            body: `Schedule updated: ${
              resJson.schedule_item?.title || item.title
            } confirmed`,
            targetTab: "athlete",
          });
          pushToast("Schedule slot approved & added");
          await animateCollapse(fetchDashboard);
        } else {
          if (scheduleResult?.proposal_id === item.id) {
            setScheduleResult(null);
            setHoveredScheduleOption(null);
          }
          pushToast("Schedule proposal dismissed");
          await animateCollapse(() => {
            setDismissedApprovalIds((prev) => [...prev, item.id]);
          });
        }
        return;
      }

      if (item.agent === "A7") {
        const response = await fetch(
          `${API_BASE}/api/games/${item.target_id}/reprice/approve`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ proposal_id: item.id, decision }),
          }
        );
        const resJson = await readResponse(response);
        triggerFlash("game", setHighlightedGameId, item.target_id, 1400);
        if (decision === "approve") {
          showPhoneBanner({
            title: "Athletics OS",
            body: `Ticket price updated: $${resJson.price_after}`,
            targetTab: "fan",
          });
        }
        pushToast(
          decision === "approve"
            ? `Approved ticket price: $${resJson.price_after}`
            : `Kept ticket price at $${resJson.price_after}`
        );
        await animateCollapse(fetchDashboard);
      }
    } catch (error) {
      const message = error.message || "Approval action failed.";
      setApiError(message);
      pushToast(message, "error");
      setResolvingApprovals((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    } finally {
      setProcessingApprovalId(null);
    }
  };

  const handleRunScenario = useCallback(
    async (scenarioKey) => {
      if (runningScenario) return;
      setRunningScenario(scenarioKey);

      try {
        if (scenarioKey === "limit") {
          setActiveView("compliance");
          const target = data.athletes.find((a) => a.id === "ath-3");
          setCompletedScenarios((prev) => ({ ...prev, limit: true }));
          if (target?.status === "HITL Pending") {
            pushToast("Devon Brooks already needs Director approval.");
            return;
          }
          await handleLogHours("ath-3");
          return;
        }

        if (scenarioKey === "clash") {
          setActiveView("scheduling");
          setScheduleAthlete("ath-3");
          setScheduleTitle("Academic Support Session");
          setScheduleLocation("Academic Hall");
          setScheduleType("Academic");
          setScheduleDate(DEMO_DATE);
          setScheduleStart("10:30");
          setScheduleEnd("11:30");
          setScheduleLoading(true);
          setScheduleError("");
          setScheduleSuccess("");
          setScheduleResult(null);
          setHoveredScheduleOption(null);
          setSelectedOption(0);

          try {
            const response = await fetch(`${API_BASE}/api/schedule/analyze`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                athlete_id: "ath-3",
                title: "Academic Support Session",
                location: "Academic Hall",
                event_type: "Academic",
                date: DEMO_DATE,
                start_time: "10:30",
                end_time: "11:30",
              }),
            });
            const result = await readResponse(response);
            setScheduleResult(result);
            recordTrace(result.trace);
            setCompletedScenarios((prev) => ({ ...prev, clash: true }));
            pushToast("Class clash simulated — review blocked & open slots");
            await fetchDashboard();
          } finally {
            setScheduleLoading(false);
          }
          return;
        }

        if (scenarioKey === "surge") {
          setActiveView("approvals");
          await handleReprice("game-2");
          setCompletedScenarios((prev) => ({ ...prev, surge: true }));
        }
      } catch (error) {
        const message = error.message || "Demo scenario failed.";
        setApiError(message);
        pushToast(message, "error");
      } finally {
        setRunningScenario(null);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [runningScenario, data.athletes]
  );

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
    onHoverOption: setHoveredScheduleOption,
    scheduleError,
    scheduleSuccess,
    onAnalyzeSchedule: handleAnalyzeSchedule,
    onApproveSchedule: handleApproveSchedule,
    onDiscardSchedule: handleDiscardSchedule,
  };

  const sortedAthletes = useMemo(() => {
    return [...data.athletes].sort((a, b) => {
      const aRisk = a.status === "HITL Pending" || a.cara_hours >= 20 ? 1 : 0;
      const bRisk = b.status === "HITL Pending" || b.cara_hours >= 20 ? 1 : 0;
      if (aRisk !== bRisk) return bRisk - aRisk;
      if (a.cara_hours !== b.cara_hours) return b.cara_hours - a.cara_hours;
      return (a.name || "").localeCompare(b.name || "");
    });
  }, [data.athletes]);

  const complianceScaleMax = useMemo(
    () =>
      Math.max(
        28,
        ...data.athletes.map((athlete) => Number(athlete.cara_hours || 0) + 2)
      ),
    [data.athletes]
  );

  const capTickPct = (20 / complianceScaleMax) * 100;

  const watchAthletes = useMemo(
    () =>
      sortedAthletes.filter(
        (athlete) =>
          athlete.cara_hours >= 17 || athlete.status === "HITL Pending"
      ),
    [sortedAthletes]
  );

  const selectedAthleteName =
    data.athletes.find((athlete) => athlete.id === scheduleAthlete)?.name ||
    "Selected athlete";

  const athleteSchedule = useMemo(
    () =>
      data.schedule.filter(
        (item) => !item.athlete_id || item.athlete_id === scheduleAthlete
      ),
    [data.schedule, scheduleAthlete]
  );

  const formStartMin = parseTimeToMinutes(scheduleStart);
  const formEndMin = parseTimeToMinutes(scheduleEnd);

  const liveConflictIds = useMemo(() => {
    const ids = new Set();
    if (
      formStartMin === null ||
      formEndMin === null ||
      formEndMin <= formStartMin
    ) {
      return ids;
    }

    athleteSchedule.forEach((item) => {
      const interval = getScheduleItemInterval(item);
      if (
        intervalsOverlap(formStartMin, formEndMin, interval.start, interval.end)
      ) {
        ids.add(item.id);
      }
    });

    return ids;
  }, [athleteSchedule, formStartMin, formEndMin]);

  const activePreviewOption =
    scheduleResult?.alternatives?.length > 0
      ? hoveredScheduleOption ||
        scheduleResult.alternatives[selectedOption] ||
        null
      : null;

  const displaySchedule = useMemo(() => {
    const items = athleteSchedule.map((item) => {
      const interval = getScheduleItemInterval(item);
      return {
        ...item,
        isGhost: false,
        sortMin: interval.start ?? 9999,
      };
    });

    if (activePreviewOption) {
      items.push({
        id: "ghost-preview",
        isGhost: true,
        title: scheduleTitle.trim() || "Proposed commitment",
        location: scheduleLocation.trim() || "Campus",
        type: scheduleType,
        start_time: activePreviewOption.start_time,
        end_time: activePreviewOption.end_time,
        sortMin: parseTimeToMinutes(activePreviewOption.start_time) ?? 9999,
      });
    }

    return items.sort((a, b) => a.sortMin - b.sortMin);
  }, [
    athleteSchedule,
    activePreviewOption,
    scheduleTitle,
    scheduleLocation,
    scheduleType,
  ]);

  const paletteCommands = useMemo(
    () => [
      {
        id: "scenario-limit",
        group: "Demo scenarios",
        label: "1. Trigger 20h limit",
        description:
          "Log Devon Brooks past the weekly cap to lock for Director review",
        icon: ShieldCheck,
        completed: completedScenarios.limit,
        disabled: runningScenario !== null || initialLoading,
        keywords: "compliance limit hours hitl devon brooks a1",
        action: () => handleRunScenario("limit"),
      },
      {
        id: "scenario-clash",
        group: "Demo scenarios",
        label: "2. Simulate class clash",
        description: "Test 10:30–11:30 overlap against Sports Analytics 201",
        icon: Calendar,
        completed: completedScenarios.clash,
        disabled: runningScenario !== null || initialLoading,
        keywords: "schedule conflict overlap class a2",
        action: () => handleRunScenario("clash"),
      },
      {
        id: "scenario-surge",
        group: "Demo scenarios",
        label: "3. Simulate ticket surge",
        description: "Propose a bounded A7 yield price adjustment",
        icon: TrendingUp,
        completed: completedScenarios.surge,
        disabled: runningScenario !== null || initialLoading,
        keywords: "ticket pricing dynamic yield surge a7",
        action: () => handleRunScenario("surge"),
      },
      {
        id: "nav-today",
        group: "Navigation",
        label: "Go to Today",
        description:
          "KPI summary, pending approvals, and roster cap watch list",
        icon: LayoutDashboard,
        keywords: "today overview approvals home dashboard",
        action: () => {
          if (surface === "mobile") setSurface("desktop");
          setActiveView("approvals");
        },
      },
      {
        id: "nav-compliance",
        group: "Navigation",
        label: "Go to Compliance",
        description: "Risk-sorted roster hours and AI eligibility checks",
        icon: ShieldCheck,
        keywords: "compliance cara hours roster",
        action: () => {
          if (surface === "mobile") setSurface("desktop");
          setActiveView("compliance");
        },
      },
      {
        id: "nav-scheduling",
        group: "Navigation",
        label: "Go to Scheduling",
        description: "Schedule assistant and live conflict timeline",
        icon: Calendar,
        keywords: "scheduling calendar commitment timeline",
        action: () => {
          if (surface === "mobile") setSurface("desktop");
          setActiveView("scheduling");
        },
      },
      {
        id: "nav-ticketing",
        group: "Navigation",
        label: "Go to Ticketing",
        description: "Upcoming games, seat inventory, and yield pricing rules",
        icon: Ticket,
        keywords: "ticketing games yield price seats",
        action: () => {
          if (surface === "mobile") setSurface("desktop");
          setActiveView("ticketing");
        },
      },
      {
        id: "nav-activity",
        group: "Navigation",
        label: "Go to Activity & trace",
        description: "Inspect agent steps, rule checks, and MCP payloads",
        icon: Activity,
        keywords: "activity trace mcp logs audit",
        action: () => {
          if (surface === "mobile") setSurface("desktop");
          setActiveView("activity");
        },
      },
      {
        id: "surface-desktop",
        group: "Workspace",
        label: "Switch to Desktop view",
        icon: Monitor,
        keywords: "desktop surface",
        action: () => setSurface("desktop"),
      },
      {
        id: "surface-split",
        group: "Workspace",
        label: "Switch to Split View",
        description: "Desktop workspace paired with live mobile phone",
        icon: Columns2,
        keywords: "split view sync dual",
        action: () => setSurface("split"),
      },
      {
        id: "surface-mobile",
        group: "Workspace",
        label: "Switch to Mobile view",
        icon: Smartphone,
        keywords: "mobile phone superapp",
        action: () => setSurface("mobile"),
      },
      {
        id: "toggle-division",
        group: "Workspace",
        label:
          division === "DI"
            ? "Switch to DII/III Turnkey"
            : "Switch to DI Enterprise",
        description:
          division === "DI"
            ? "$18,500 / yr turnkey compliance & scheduling"
            : "$145,000 / yr enterprise with NIL & dynamic pricing",
        icon: Layers,
        keywords: "division di diii enterprise turnkey tier",
        action: () => setDivision((prev) => (prev === "DI" ? "DIII" : "DI")),
      },
      {
        id: "reset-demo",
        group: "Workspace",
        label: "Reset demo data",
        description: "Restore baseline roster, schedule, and ticket prices",
        icon: RotateCcw,
        keywords: "reset restore baseline",
        action: () => setResetModalOpen(true),
      },
      {
        id: "mobile-athlete",
        group: "Mobile phone",
        label: "Open phone Athlete Hub",
        icon: Calendar,
        keywords: "athlete hub phone schedule",
        action: () => {
          if (surface === "desktop") setSurface("split");
          setActiveRoadmapApp(null);
          setShowMobileCompliance(false);
          setMobileTab("athlete");
        },
      },
      {
        id: "mobile-fan",
        group: "Mobile phone",
        label: "Open phone Fan Concierge",
        icon: MessageSquare,
        keywords: "fan concierge tickets chat",
        action: () => {
          if (surface === "desktop") setSurface("split");
          setActiveRoadmapApp(null);
          setShowMobileCompliance(false);
          setMobileTab("fan");
        },
      },
      {
        id: "mobile-launcher",
        group: "Mobile phone",
        label: "Open phone Apps",
        icon: Smartphone,
        keywords: "mini apps launcher phone",
        action: () => {
          if (surface === "desktop") setSurface("split");
          setActiveRoadmapApp(null);
          setShowMobileCompliance(false);
          setMobileTab("launcher");
        },
      },
    ],
    [
      completedScenarios,
      division,
      handleRunScenario,
      initialLoading,
      runningScenario,
      surface,
    ]
  );

  const apiStatusTone = initialLoading
    ? "amber"
    : apiError
    ? "red"
    : "green";
  const apiStatusLabel = initialLoading
    ? "Connecting"
    : apiError
    ? "API Offline"
    : "API Connected";

  const renderDesktopView = () => {
    if (activeView === "approvals") {
      return (
        <div className="workspace-stack">
          <div className="metric-band">
            <div className="metric-cell">
              <span className="metric-label">Annual platform tier</span>
              <span className="metric-value">
                <RollingNumber
                  value={division === "DI" ? 145000 : 18500}
                  prefix="$"
                  suffix=" / yr"
                />
              </span>
              <span className="metric-sub">
                {division === "DI" ? "DI Enterprise" : "DII/III Turnkey"}
              </span>
            </div>
            <div className="metric-cell">
              <span className="metric-label">Active roster</span>
              <span className="metric-value">
                {initialLoading ? (
                  "—"
                ) : (
                  <RollingNumber value={data.athletes.length} />
                )}
              </span>
              <span className="metric-sub">Tracked for weekly limits</span>
            </div>
            <div className="metric-cell">
              <span className="metric-label">Upcoming games</span>
              <span className="metric-value">
                {initialLoading ? (
                  "—"
                ) : (
                  <RollingNumber value={data.games.length} />
                )}
              </span>
              <span className="metric-sub">Live ticketing &amp; pricing</span>
            </div>
            <div className="metric-cell">
              <span className="metric-label">Pending review</span>
              <span className="metric-value">
                <RollingNumber value={visibleApprovals.length} />
              </span>
              <span className="metric-sub">
                {visibleApprovals.length > 0
                  ? "Requires Director decision"
                  : "All queues clear"}
              </span>
            </div>
          </div>

          <div className="card card--flush">
            <div className="card-header">
              <div>
                <h2 className="card-title">
                  <Inbox size={16} />
                  Pending approvals
                </h2>
                <p className="card-subtitle">
                  AI proposals never modify official records without explicit
                  sign-off.
                </p>
              </div>

              {visibleApprovals.length >= 5 && (
                <div
                  className="filter-tabs"
                  role="tablist"
                  aria-label="Approval filter"
                >
                  {[
                    { id: "all", label: "All" },
                    { id: "A1", label: "Compliance" },
                    { id: "A2", label: "Scheduling" },
                    { id: "A7", label: "Pricing" },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={effectiveApprovalFilter === tab.id}
                      className={`filter-tab ${
                        effectiveApprovalFilter === tab.id ? "active" : ""
                      }`}
                      onClick={() => setApprovalFilter(tab.id)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {filteredApprovals.length === 0 ? (
              <EmptyState
                icon={Inbox}
                title="No pending approvals"
                description="Trigger one of the demo workflows below to see compliance locks, schedule conflict resolution, or smart ticket pricing."
                actions={
                  <>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={runningScenario !== null || initialLoading}
                      onClick={() => handleRunScenario("limit")}
                    >
                      Trigger 20h limit
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={runningScenario !== null || initialLoading}
                      onClick={() => handleRunScenario("clash")}
                    >
                      Simulate class clash
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={runningScenario !== null || initialLoading}
                      onClick={() => handleRunScenario("surge")}
                    >
                      Simulate ticket surge
                    </button>
                  </>
                }
              />
            ) : (
              <div className="approval-list">
                {filteredApprovals.map((item) => {
                  const isBusy = processingApprovalId === item.id;
                  const resolving = resolvingApprovals[item.id];
                  const firstAlt = item.details?.alternatives?.[0];

                  return (
                    <div
                      key={item.id}
                      className={`approval-row-shell ${
                        resolving?.collapsing ? "collapsing" : ""
                      }`}
                    >
                      <div className="approval-row-inner">
                        <div className="approval-row">
                          <div className="approval-row-main">
                            <div className="approval-head">
                              <span className="approval-category">
                                {APPROVAL_CATEGORIES[item.agent] || item.agent}
                              </span>
                              <span className="approval-title">{item.title}</span>
                            </div>

                            <div className="approval-summary">
                              {item.agent === "A7" && item.details?.rationale
                                ? item.details.rationale
                                : formatApprovalSummary(item.summary)}
                            </div>

                            {item.agent === "A2" && firstAlt && (
                              <div className="approval-diff">
                                Proposed slot:{" "}
                                {formatTime(firstAlt.start_time)} –{" "}
                                {formatTime(firstAlt.end_time)}
                              </div>
                            )}

                            {item.agent === "A7" && (
                              <div className="approval-diff">
                                Old price: ${item.details?.current_price} —
                                Suggested price: ${item.details?.proposed_price}
                              </div>
                            )}
                          </div>

                          <div className="approval-actions">
                            {resolving ? (
                              <span className="btn btn-confirmed btn-sm">
                                <Check size={13} />
                                {resolving.decision === "approve"
                                  ? "Approved"
                                  : "Rejected"}
                              </span>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className="btn btn-hitl-block btn-sm"
                                  disabled={isBusy}
                                  onClick={() =>
                                    handleInboxDecision(item, "reject")
                                  }
                                >
                                  <XCircle size={13} />
                                  Reject
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-hitl-approve btn-sm"
                                  disabled={isBusy}
                                  onClick={() =>
                                    handleInboxDecision(item, "approve")
                                  }
                                >
                                  {isBusy ? (
                                    <Loader2 size={13} className="spin" />
                                  ) : (
                                    <CheckCircle size={13} />
                                  )}
                                  Approve
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="card card--flush">
            <div className="card-header">
              <div>
                <h2 className="card-title">
                  <ShieldCheck size={16} />
                  Athletes near or over 20h cap
                </h2>
                <p className="card-subtitle">
                  At-a-glance weekly practice risk. Select an athlete to inspect
                  full compliance details.
                </p>
              </div>
            </div>

            {watchAthletes.length === 0 ? (
              <EmptyState
                icon={ShieldCheck}
                title="All athletes under weekly limit"
                description="No athletes are currently approaching or exceeding the 20-hour weekly cap."
              />
            ) : (
              <div className="watch-list">
                {watchAthletes.map((athlete) => {
                  const pct = Math.min(
                    100,
                    (athlete.cara_hours / complianceScaleMax) * 100
                  );
                  const tone =
                    athlete.cara_hours >= 20
                      ? "danger"
                      : athlete.cara_hours >= 17
                      ? "warn"
                      : "safe";
                  const isPending = athlete.status === "HITL Pending";

                  return (
                    <button
                      key={athlete.id}
                      type="button"
                      className="watch-row"
                      onClick={() => setActiveView("compliance")}
                    >
                      <div className="athlete-identity">
                        <span className="avatar-chip" aria-hidden="true">
                          {getInitials(athlete.name)}
                        </span>
                        <div className="athlete-cell">
                          <span className="athlete-name">{athlete.name}</span>
                          <span className="athlete-sport">{athlete.sport}</span>
                        </div>
                      </div>

                      <div className="watch-row-right">
                        <div className="watch-bar-wrap">
                          <div className="cara-track-wrap">
                            <div className="cara-track">
                              <div
                                className={`cara-fill ${tone}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span
                              className="cara-cap-tick"
                              style={{ left: `${capTickPct}%` }}
                              aria-hidden="true"
                            />
                            <span
                              className="cara-cap-label"
                              style={{ left: `${capTickPct}%` }}
                              aria-hidden="true"
                            >
                              20h
                            </span>
                          </div>
                        </div>
                        <span className="watch-hours tabular-nums">
                          <strong>{athlete.cara_hours}</strong> / 20h
                        </span>
                        <StatusText
                          label={formatAthleteStatus(athlete.status)}
                          tone={isPending ? "amber" : "green"}
                        />
                        <ChevronRight
                          size={14}
                          className="watch-chevron"
                          aria-hidden="true"
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      );
    }

    if (activeView === "compliance") {
      return (
        <div className="flat-section">
          <CardProgressBar active={assessingAthleteId !== null} />
          <div className="flat-section-header">
            <div>
              <h2 className="flat-section-title">
                <ShieldCheck size={16} />
                Roster compliance &amp; weekly practice hours
              </h2>
              <p className="flat-section-subtitle">
                Sorted by highest weekly risk. Athletes reaching the 20-hour
                cap require Director approval before logging more hours.
              </p>
            </div>
          </div>

          {initialLoading && sortedAthletes.length === 0 ? (
            <EmptyState
              icon={Loader2}
              title="Loading roster compliance records..."
            />
          ) : sortedAthletes.length === 0 ? (
            <EmptyState
              icon={ShieldCheck}
              title="No athlete records available"
              description="Reset the demo or verify the backend connection."
            />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Athlete</th>
                    <th>GPA</th>
                    <th>Weekly practice hours</th>
                    {division === "DI" && (
                      <th>
                        NIL{" "}
                        <InfoTip
                          label="About NIL"
                          text="NIL (Name, Image & Likeness): endorsement eligibility status tracked in Division I Enterprise mode."
                        />
                      </th>
                    )}
                    <th>Status</th>
                    <th className="th-right">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {sortedAthletes.map((athlete) => {
                    const isLogging = loggingAthleteId === athlete.id;
                    const isAssessing = assessingAthleteId === athlete.id;
                    const caraPct = Math.min(
                      100,
                      (athlete.cara_hours / complianceScaleMax) * 100
                    );
                    const caraTone =
                      athlete.cara_hours >= 20
                        ? "danger"
                        : athlete.cara_hours >= 17
                        ? "warn"
                        : "safe";
                    const isHitlPending = athlete.status === "HITL Pending";
                    const isRestricted = athlete.status.includes("Restricted");
                    const isSynced = highlightedAthleteId === athlete.id;

                    return (
                      <tr
                        key={athlete.id}
                        className={isSynced ? "row-sync-flash" : ""}
                      >
                        <td>
                          <div className="athlete-identity">
                            <span className="avatar-chip" aria-hidden="true">
                              {getInitials(athlete.name)}
                            </span>
                            <div className="athlete-cell">
                              <span className="athlete-name">
                                {athlete.name}
                              </span>
                              <span className="athlete-sport">
                                {athlete.sport}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td>{athlete.gpa}</td>
                        <td>
                          <div className="cara-cell">
                            <div className="cara-meta">
                              <span>
                                <strong>{athlete.cara_hours}</strong> / 20h
                              </span>
                            </div>
                            <div className="cara-track-wrap">
                              <div className="cara-track">
                                <div
                                  className={`cara-fill ${caraTone}`}
                                  style={{ width: `${caraPct}%` }}
                                />
                              </div>
                              <span
                                className="cara-cap-tick"
                                style={{ left: `${capTickPct}%` }}
                                title="20h weekly cap"
                                aria-hidden="true"
                              />
                              <span
                                className="cara-cap-label"
                                style={{ left: `${capTickPct}%` }}
                                aria-hidden="true"
                              >
                                20h
                              </span>
                            </div>
                          </div>
                        </td>

                        {division === "DI" && (
                          <td>
                            <span className="nil-verified">Verified</span>
                          </td>
                        )}

                        <td>
                          <StatusText
                            label={formatAthleteStatus(athlete.status)}
                            tone={
                              isHitlPending
                                ? "amber"
                                : isRestricted
                                ? "red"
                                : "green"
                            }
                          />
                        </td>

                        <td className="td-right">
                          <div className="action-row">
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => handleLogHours(athlete.id)}
                              disabled={isLogging || isHitlPending}
                              title={
                                isHitlPending
                                  ? "Locked pending Director approval"
                                  : undefined
                              }
                            >
                              {isLogging ? (
                                <>
                                  <Loader2 size={13} className="spin" />
                                  Logging...
                                </>
                              ) : (
                                "+3 Hrs"
                              )}
                            </button>

                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => handleAssessCompliance(athlete.id)}
                              disabled={assessingAthleteId !== null}
                            >
                              {isAssessing ? (
                                <>
                                  <Loader2 size={13} className="spin" />
                                  Assessing...
                                </>
                              ) : (
                                "Assess"
                              )}
                            </button>

                            {isHitlPending && (
                              <button
                                type="button"
                                className="btn btn-review btn-sm"
                                onClick={() => setActiveView("approvals")}
                              >
                                Review
                              </button>
                            )}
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
            <ThinkingBar
              steps={[
                "Reading roster",
                "Checking 20h rule",
                "Validating output",
              ]}
            />
          )}

          {assessment && (
            <div className="assessment-panel">
              <div className="assessment-heading">
                <span>Compliance assessment — {assessment.athlete?.name}</span>
                <StatusText
                  label={
                    assessment.risk_level === "high"
                      ? "High risk"
                      : assessment.risk_level === "watch"
                      ? "Watch risk"
                      : "Low risk"
                  }
                  tone={
                    assessment.risk_level === "high"
                      ? "red"
                      : assessment.risk_level === "watch"
                      ? "amber"
                      : "green"
                  }
                />
              </div>

              {assessment.trace?.summary && (
                <div className="trace-summary">
                  <span>{cleanTraceSummary(assessment.trace.summary)}</span>
                </div>
              )}

              <p>{assessment.assessment}</p>

              <p>
                <strong>Recommendation:</strong> {assessment.recommendation}
              </p>

              <small>
                Source:{" "}
                {formatProviderLabel(assessment.provider, assessment.model)}.
                Human review remains required for consequential decisions.
              </small>
            </div>
          )}
        </div>
      );
    }

    if (activeView === "scheduling") {
      return (
        <div className="scheduling-grid">
          <div className="card">
            <ScheduleAssistant {...scheduleAssistantProps} />
          </div>

          <div className="card card--flush">
            <div className="card-header">
              <div>
                <h2 className="card-title">
                  <Calendar size={16} />
                  Today&apos;s schedule
                </h2>
                <p className="card-subtitle">
                  Chronological timeline for {selectedAthleteName} on{" "}
                  {formatShortDate(scheduleDate)}.
                </p>
              </div>
            </div>

            {displaySchedule.length === 0 ? (
              <EmptyState
                icon={Calendar}
                title="No scheduled events"
                description="Add an athlete commitment using the form to populate the timeline."
              />
            ) : (
              <div className="timeline-list">
                {displaySchedule.map((item) => {
                  const hasConflict =
                    !item.isGhost && liveConflictIds.has(item.id);
                  const isSynced =
                    !item.isGhost && highlightedScheduleId === item.id;
                  const itemClass = item.isGhost
                    ? "timeline-item timeline-item--ghost"
                    : hasConflict
                    ? "timeline-item timeline-item--conflict"
                    : isSynced
                    ? "timeline-item row-sync-flash"
                    : "timeline-item";

                  const interval = getScheduleItemInterval(item);
                  const startLabel = item.start_time
                    ? formatTime(item.start_time)
                    : interval.startStr
                    ? formatTime(interval.startStr)
                    : item.time;
                  const rangeLabel = item.end_time
                    ? `${startLabel} – ${formatTime(item.end_time)}`
                    : startLabel;

                  return (
                    <div key={item.id} className={itemClass}>
                      <div className="timeline-time-col tabular-nums">
                        {startLabel}
                      </div>

                      <div className="timeline-axis" aria-hidden="true">
                        <span className="timeline-dot" />
                        <span className="timeline-line" />
                      </div>

                      <div className="timeline-content">
                        <div className="timeline-content-top">
                          <div>
                            <div className="timeline-title">{item.title}</div>
                            <div className="timeline-meta tabular-nums">
                              {rangeLabel} — {item.location}
                            </div>
                          </div>

                          <div className="schedule-row-right">
                            {item.isGhost ? (
                              <span className="schedule-preview-tag">
                                Proposed
                              </span>
                            ) : hasConflict ? (
                              <span className="schedule-overlap-tag">
                                Overlaps
                              </span>
                            ) : isSynced ? (
                              <span className="sync-pill">Synced</span>
                            ) : null}
                            <span className="schedule-event-type">
                              {item.type}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      );
    }

    if (activeView === "ticketing") {
      return (
        <div className="flat-section">
          <div className="flat-section-header">
            <div>
              <h2 className="flat-section-title">
                <Ticket size={16} />
                Upcoming games &amp; yield rules
              </h2>
              <p className="flat-section-subtitle">
                Monitor live seat inventory and suggest bounded ticket price
                adjustments for Director approval.
              </p>
            </div>
          </div>

          {data.games.length === 0 ? (
            <EmptyState
              icon={Ticket}
              title="No games loaded"
              description="Check that the backend API is running."
            />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Schedule &amp; venue</th>
                    <th>Seats left</th>
                    <th>Current price</th>
                    {division === "DI" && (
                      <th className="th-right">Action</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {data.games.map((game) => {
                    const isRepricing = repricingGameId === game.id;
                    const isSynced = highlightedGameId === game.id;
                    return (
                      <tr
                        key={game.id}
                        className={isSynced ? "row-sync-flash" : ""}
                      >
                        <td>
                          <div className="athlete-cell">
                            <span className="athlete-name">{game.matchup}</span>
                            <span className="athlete-sport">{game.sport}</span>
                          </div>
                        </td>
                        <td>
                          <div className="venue-cell">
                            <span className="venue-date">{game.date}</span>
                            <span className="venue-location">{game.venue}</span>
                          </div>
                        </td>
                        <td>
                          <div className="seats-sync-cell">
                            <StatusText
                              label={
                                <>
                                  <RollingNumber value={game.seats_left} /> /{" "}
                                  {game.total_seats}
                                </>
                              }
                              tone={game.seats_left <= 30 ? "amber" : "green"}
                            />
                            {isSynced && (
                              <span className="sync-pill">Synced</span>
                            )}
                          </div>
                        </td>
                        <td>
                          <strong>
                            <RollingNumber
                              value={game.current_price}
                              prefix="$"
                            />
                          </strong>
                        </td>
                        {division === "DI" && (
                          <td className="td-right">
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              disabled={isRepricing}
                              onClick={() => handleReprice(game.id)}
                            >
                              {isRepricing ? (
                                <>
                                  <Loader2 size={13} className="spin" />
                                  Suggesting...
                                </>
                              ) : (
                                <>
                                  <TrendingUp size={13} />
                                  Suggest price
                                </>
                              )}
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      );
    }

    return (
      <ActivityTraceView
        traceHistory={traceHistory}
        agentLogs={data.agent_logs}
      />
    );
  };

  return (
    <div className="app-shell">
      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      <ConfirmModal
        open={resetModalOpen}
        title="Reset demonstration data?"
        description="This clears pending approvals, recent AI traces, and restores the baseline roster, schedule, and ticket prices."
        confirmLabel="Reset demo"
        busy={resetting}
        onConfirm={handleConfirmReset}
        onCancel={() => setResetModalOpen(false)}
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        commands={paletteCommands}
      />

      {surface !== "mobile" && (
        <Sidebar
          division={division}
          setDivision={setDivision}
          activeView={activeView}
          setActiveView={setActiveView}
          pendingCount={visibleApprovals.length}
          demoMenuOpen={demoMenuOpen}
          setDemoMenuOpen={setDemoMenuOpen}
          runningScenario={runningScenario}
          initialLoading={initialLoading}
          onRunScenario={handleRunScenario}
          onRequestReset={() => setResetModalOpen(true)}
          onOpenPalette={() => setPaletteOpen(true)}
          resetting={resetting}
          apiStatusTone={apiStatusTone}
          apiStatusLabel={apiStatusLabel}
        />
      )}

      <div className="app-main">
        <header className="page-header">
          <div className="page-header-breadcrumb">
            <span className="page-header-org">Athletics OS</span>
            <span className="page-header-sep" aria-hidden="true">
              /
            </span>
            <h1 className="page-header-title">
              {surface === "mobile"
                ? "Mobile super app"
                : VIEW_TITLES[activeView] || "Workspace"}
            </h1>
          </div>

          <div className="page-header-controls">
            {surface === "mobile" && (
              <div className="header-select-wrap">
                <select
                  className="header-select"
                  aria-label="Division tier"
                  value={division}
                  onChange={(event) => setDivision(event.target.value)}
                >
                  <option value="DI">DI Enterprise</option>
                  <option value="DIII">DII/III Turnkey</option>
                </select>
                <ChevronDown size={13} className="sidebar-select-chevron" />
              </div>
            )}

            <button
              type="button"
              className="kbd-trigger"
              onClick={() => setPaletteOpen(true)}
              title="Open command palette (Ctrl+K)"
            >
              ⌘K
            </button>

            <div className="segmented" role="group" aria-label="Surface mode">
              <button
                type="button"
                className={`segmented-btn ${
                  surface === "desktop" ? "active" : ""
                }`}
                aria-pressed={surface === "desktop"}
                onClick={() => setSurface("desktop")}
              >
                <Monitor size={14} />
                Desktop
              </button>

              <button
                type="button"
                className={`segmented-btn ${surface === "split" ? "active" : ""}`}
                aria-pressed={surface === "split"}
                onClick={() => setSurface("split")}
              >
                <Columns2 size={14} />
                Split View
              </button>

              <button
                type="button"
                className={`segmented-btn ${
                  surface === "mobile" ? "active" : ""
                }`}
                aria-pressed={surface === "mobile"}
                onClick={() => setSurface("mobile")}
              >
                <Smartphone size={14} />
                Mobile
              </button>
            </div>
          </div>
        </header>

        <main
          className={
            surface === "mobile"
              ? "workspace-body workspace-body--mobile"
              : surface === "split"
              ? "workspace-body workspace-body--split"
              : "workspace-body"
          }
        >
          {apiError && (
            <div className="hitl-box" role="alert">
              <div className="hitl-header">
                <AlertTriangle size={15} />
                <span>API Connection Notice</span>
              </div>
              <p style={{ margin: "4px 0 0" }}>{apiError}</p>
            </div>
          )}

          {surface === "mobile" ? (
            <MobileSuperApp
              division={division}
              mobileTab={mobileTab}
              setMobileTab={setMobileTab}
              activeRoadmapApp={activeRoadmapApp}
              setActiveRoadmapApp={setActiveRoadmapApp}
              showMobileCompliance={showMobileCompliance}
              setShowMobileCompliance={setShowMobileCompliance}
              data={data}
              scheduleAssistantProps={scheduleAssistantProps}
              fanMessages={fanMessages}
              fanLoading={fanLoading}
              fanQuestion={fanQuestion}
              setFanQuestion={setFanQuestion}
              chatThreadRef={chatThreadRef}
              handleFanAsk={handleFanAsk}
              handleQuickPromptClick={handleQuickPromptClick}
              quickPrompts={FAN_QUICK_PROMPTS}
              bookingGameId={bookingGameId}
              repricingGameId={repricingGameId}
              handleBookTicket={handleBookTicket}
              handleReprice={handleReprice}
              phoneBanner={phoneBanner}
              onBannerClick={handleBannerClick}
              highlightedScheduleId={highlightedScheduleId}
              highlightedAthleteId={highlightedAthleteId}
              highlightedGameId={highlightedGameId}
              complianceScaleMax={complianceScaleMax}
              selectedAthleteId={scheduleAthlete}
            />
          ) : surface === "split" ? (
            <div className="split-workspace">
              <div className="split-desktop-pane">
                {renderDesktopView()}
                <footer className="quiet-footer">
                  Demo environment using illustrative compliance, scheduling,
                  and ticketing data.
                </footer>
              </div>

              <div className="split-mobile-pane">
                <MobileSuperApp
                  division={division}
                  mobileTab={mobileTab}
                  setMobileTab={setMobileTab}
                  activeRoadmapApp={activeRoadmapApp}
                  setActiveRoadmapApp={setActiveRoadmapApp}
                  showMobileCompliance={showMobileCompliance}
                  setShowMobileCompliance={setShowMobileCompliance}
                  data={data}
                  scheduleAssistantProps={scheduleAssistantProps}
                  fanMessages={fanMessages}
                  fanLoading={fanLoading}
                  fanQuestion={fanQuestion}
                  setFanQuestion={setFanQuestion}
                  chatThreadRef={chatThreadRef}
                  handleFanAsk={handleFanAsk}
                  handleQuickPromptClick={handleQuickPromptClick}
                  quickPrompts={FAN_QUICK_PROMPTS}
                  bookingGameId={bookingGameId}
                  repricingGameId={repricingGameId}
                  handleBookTicket={handleBookTicket}
                  handleReprice={handleReprice}
                  phoneBanner={phoneBanner}
                  onBannerClick={handleBannerClick}
                  highlightedScheduleId={highlightedScheduleId}
                  highlightedAthleteId={highlightedAthleteId}
                  highlightedGameId={highlightedGameId}
                  complianceScaleMax={complianceScaleMax}
                  selectedAthleteId={scheduleAthlete}
                />
              </div>
            </div>
          ) : (
            <div>
              {renderDesktopView()}
              <footer className="quiet-footer">
                Demo environment using illustrative compliance, scheduling, and
                ticketing data.
              </footer>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
