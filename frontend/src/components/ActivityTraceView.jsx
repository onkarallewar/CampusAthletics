import { useMemo, useState } from "react";
import { Activity, ChevronDown, ChevronUp } from "lucide-react";
import {
  cleanActivityCopy,
  cleanTraceSummary,
  clockToSeconds,
  formatShortClock,
  getAgentCode,
} from "../utils/formatters.js";
import { EmptyState, InfoTip } from "./ui.jsx";

const STAGE_LABELS = {
  Sense: "Looked at data",
  Plan: "Gemini / rule plan",
  "Guardrail Check": "Checked rules",
  "HITL Gate": "Approval gate",
};

export function ActivityTraceView({ traceHistory, agentLogs }) {
  const [filter, setFilter] = useState("all");
  const [expandedTraceId, setExpandedTraceId] = useState(null);
  const [expandedStepKey, setExpandedStepKey] = useState(null);

  const visibleLogs = useMemo(() => {
    return agentLogs.filter((log) => {
      const logAgent = log.agent || "";
      const logAction = log.action || "";
      if (
        logAgent.includes("Director Review") ||
        logAction.includes("initialized") ||
        logAction.includes("reset")
      ) {
        return true;
      }

      const logCode = getAgentCode(logAgent);
      const logSec = clockToSeconds(log.time);
      const logClock = formatShortClock(log.time);
      if (!logCode) return true;

      const hasMatchingTrace = traceHistory.some((trace) => {
        if (getAgentCode(trace.agent) !== logCode) return false;
        const traceClock = formatShortClock(trace.timestamp);
        if (logClock && traceClock && logClock === traceClock) return true;
        const traceSec = clockToSeconds(trace.timestamp);
        if (logSec === null || traceSec === null) return false;
        const diff = Math.abs(logSec - traceSec);
        return diff <= 60 || Math.abs(diff - 86400) <= 60;
      });

      return !hasMatchingTrace;
    });
  }, [agentLogs, traceHistory]);

  const timelineEntries = useMemo(() => {
    const traceItems = traceHistory.map((trace, idx) => ({
      kind: "trace",
      key: trace.id,
      sortSeconds: clockToSeconds(trace.timestamp),
      order: idx,
      trace,
    }));

    const logItems =
      filter === "all"
        ? visibleLogs.map((log, idx) => ({
            kind: "log",
            key: `log-${log.time}-${idx}`,
            sortSeconds: clockToSeconds(log.time),
            order: idx,
            log,
          }))
        : [];

    return [...traceItems, ...logItems].sort((a, b) => {
      if (a.sortSeconds !== null && b.sortSeconds !== null) {
        if (b.sortSeconds !== a.sortSeconds) {
          return b.sortSeconds - a.sortSeconds;
        }
      } else if (a.sortSeconds !== null) {
        return -1;
      } else if (b.sortSeconds !== null) {
        return 1;
      }
      if (a.kind !== b.kind) return a.kind === "trace" ? -1 : 1;
      return a.order - b.order;
    });
  }, [filter, traceHistory, visibleLogs]);

  const hasContent = timelineEntries.length > 0;

  return (
    <div className="flat-section">
      <div className="flat-section-header">
        <div>
          <h2 className="flat-section-title">
            <Activity size={16} />
            Activity &amp; execution trace
            <InfoTip
              label="About MCP"
              text="Model Context Protocol (MCP): standard tool bus that lets AI agents read live app data while blocking unauthorized writes."
            />
          </h2>
          <p className="flat-section-subtitle">
            Plain-English audit timeline. Expand any AI trace to inspect rule
            checks and MCP payloads.
          </p>
        </div>

        <div className="filter-tabs" role="tablist" aria-label="Activity filter">
          <button
            type="button"
            role="tab"
            aria-selected={filter === "all"}
            className={`filter-tab ${filter === "all" ? "active" : ""}`}
            onClick={() => setFilter("all")}
          >
            All activity
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === "traces"}
            className={`filter-tab ${filter === "traces" ? "active" : ""}`}
            onClick={() => setFilter("traces")}
          >
            <span>AI traces</span>
            {traceHistory.length > 0 && (
              <span className="filter-tab-count">{traceHistory.length}</span>
            )}
          </button>
        </div>
      </div>

      {!hasContent ? (
        <EmptyState
          icon={Activity}
          title={
            filter === "traces"
              ? "No AI traces recorded yet"
              : "No activity recorded yet"
          }
          description="Trigger an assessment, schedule check, pricing proposal, or fan query to inspect its step-by-step execution trace."
        />
      ) : (
        <div className="activity-list">
          {timelineEntries.map((entry) => {
            if (entry.kind === "log") {
              const { log } = entry;
              return (
                <div key={entry.key} className="activity-entry">
                  <div className="activity-meta">
                    <span className="activity-agent">{log.agent}</span>
                    <span className="activity-time">
                      {formatShortClock(log.time)}
                    </span>
                  </div>
                  <div className="activity-text">
                    {cleanActivityCopy(log.action)}
                  </div>
                </div>
              );
            }

            const { trace } = entry;
            const isExpanded = expandedTraceId === trace.id;

            return (
              <div key={entry.key} className="activity-entry">
                <button
                  type="button"
                  className="activity-row-btn"
                  aria-expanded={isExpanded}
                  onClick={() => {
                    setExpandedTraceId(isExpanded ? null : trace.id);
                    setExpandedStepKey(null);
                  }}
                >
                  <div className="activity-row-header">
                    <div>
                      <div className="activity-meta">
                        <span className="activity-agent">{trace.agent}</span>
                        <span className="activity-time">
                          {formatShortClock(trace.timestamp)}
                        </span>
                      </div>
                      <div className="activity-text">
                        {cleanTraceSummary(trace.summary)}
                      </div>
                    </div>
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        fontSize: 12,
                        fontWeight: 500,
                        color: "var(--text-muted)",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {isExpanded ? "Hide" : "Inspect"}
                      {isExpanded ? (
                        <ChevronUp size={14} />
                      ) : (
                        <ChevronDown size={14} />
                      )}
                    </span>
                  </div>
                </button>

                <div
                  className={`activity-trace-collapse ${
                    isExpanded ? "open" : ""
                  }`}
                  aria-hidden={!isExpanded}
                >
                  <div className="activity-trace-collapse-inner">
                    <div className="activity-trace-panel">
                      <div className="trace-pipeline">
                        {(trace.steps || []).map((step, idx) => {
                          const stepKey = `${trace.id}-${idx}`;
                          const stepOpen = expandedStepKey === stepKey;
                          const dotClass =
                            step.status === "blocked"
                              ? "red"
                              : step.status === "pending" ||
                                step.status === "fallback"
                              ? "amber"
                              : "green";

                          return (
                            <button
                              key={stepKey}
                              type="button"
                              tabIndex={isExpanded ? 0 : -1}
                              className={`trace-step-card ${
                                stepOpen ? "expanded" : ""
                              }`}
                              onClick={() =>
                                setExpandedStepKey(stepOpen ? null : stepKey)
                              }
                            >
                              <div className="trace-step-head">
                                <span className="trace-step-stage">
                                  <span
                                    className={`status-dot ${dotClass}`}
                                    aria-hidden="true"
                                  />
                                  {STAGE_LABELS[step.stage] || step.stage}
                                </span>
                                {stepOpen ? (
                                  <ChevronUp size={13} />
                                ) : (
                                  <ChevronDown size={13} />
                                )}
                              </div>
                              <div className="trace-step-detail">
                                {step.detail}
                              </div>
                              {stepOpen && (
                                <pre className="trace-raw-json">
                                  {JSON.stringify(step, null, 2)}
                                </pre>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {trace.rejected_candidates?.length > 0 && (
                        <div className="rejected-list" style={{ marginTop: 10 }}>
                          <div
                            style={{
                              fontSize: 11.5,
                              fontWeight: 600,
                              color: "#991B1B",
                            }}
                          >
                            Blocked suggestions
                          </div>
                          {trace.rejected_candidates.map((item, idx) => (
                            <div key={idx} className="rejected-item">
                              <span className="rejected-item-slot">
                                {item.slot ||
                                  item.tool ||
                                  item.candidate ||
                                  (item.candidate_price !== undefined
                                    ? `$${item.candidate_price}`
                                    : "Blocked")}
                              </span>
                              <span>{item.reason}</span>
                            </div>
                          ))}
                        </div>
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
  );
}
