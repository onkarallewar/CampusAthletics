import {
  AlertTriangle,
  Calendar,
  CheckCircle,
  Loader2,
} from "lucide-react";
import {
  cleanTraceSummary,
  formatProviderLabel,
  formatTime,
} from "../utils/formatters.js";
import { CardProgressBar, StatusText, ThinkingBar } from "./ui.jsx";

export function ScheduleAssistant({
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
  onHoverOption = null,
  scheduleError,
  scheduleSuccess,
  onAnalyzeSchedule,
  onApproveSchedule,
  onDiscardSchedule,
}) {
  return (
    <div>
      <CardProgressBar active={scheduleLoading} />
      <div className="schedule-header">
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <Calendar size={15} />
          <span>Schedule assistant</span>
        </span>
      </div>

      <form onSubmit={onAnalyzeSchedule}>
        <div className={`form-grid ${compact ? "compact" : ""}`}>
          <div className="form-field">
            <label className="form-label">Athlete</label>
            <select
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
            <label className="form-label">Commitment title</label>
            <input
              className="form-input"
              value={scheduleTitle}
              onChange={(event) => setScheduleTitle(event.target.value)}
              minLength={3}
              maxLength={120}
              required
            />
          </div>

          <div className="form-field">
            <label className="form-label">Event type</label>
            <select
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
            <label className="form-label">Location</label>
            <input
              className="form-input"
              value={scheduleLocation}
              onChange={(event) => setScheduleLocation(event.target.value)}
              maxLength={120}
              required
            />
          </div>

          <div className="form-field">
            <label className="form-label">Date</label>
            <input
              type="date"
              className="form-input"
              value={scheduleDate}
              onChange={(event) => setScheduleDate(event.target.value)}
              required
            />
          </div>

          <div className="form-time-pair">
            <div className="form-field">
              <label className="form-label">Start time</label>
              <input
                type="time"
                className="form-input"
                value={scheduleStart}
                onChange={(event) => setScheduleStart(event.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label">End time</label>
              <input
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
            justifyContent: "center",
            marginTop: 12,
          }}
        >
          {scheduleLoading ? (
            <>
              <Loader2 size={14} className="spin" />
              Checking schedule...
            </>
          ) : (
            "Check schedule conflicts"
          )}
        </button>
      </form>

      {scheduleLoading && (
        <ThinkingBar
          steps={[
            "Reading calendar",
            "Detecting overlaps",
            "Validating open slots",
          ]}
        />
      )}

      {scheduleError && (
        <div className="hitl-box" role="alert" style={{ marginTop: 12 }}>
          <div className="hitl-header" style={{ marginBottom: 4 }}>
            <AlertTriangle size={14} />
            <span>Schedule error</span>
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
            <span>Schedule analysis result</span>
            <StatusText
              label={
                scheduleResult.has_conflicts
                  ? `${scheduleResult.conflicts.length} conflict(s)`
                  : "No conflicts"
              }
              tone={scheduleResult.has_conflicts ? "amber" : "green"}
            />
          </div>

          <p
            style={{
              fontSize: 12,
              color: "var(--text-secondary)",
              margin: "0 0 8px",
            }}
          >
            Athlete: <strong>{scheduleResult.athlete}</strong>
          </p>

          {scheduleResult.trace?.summary && (
            <div className="trace-summary">
              <span>{cleanTraceSummary(scheduleResult.trace.summary)}</span>
            </div>
          )}

          {scheduleResult.rejected_candidates?.length > 0 && (
            <div className="rejected-list">
              <div
                style={{
                  fontSize: 11.5,
                  fontWeight: 600,
                  color: "#991B1B",
                }}
              >
                Blocked by schedule rules
              </div>
              {scheduleResult.rejected_candidates.map((item, idx) => (
                <div key={`${item.slot}-${idx}`} className="rejected-item">
                  <span className="rejected-item-slot">{item.slot}</span>
                  <span>{item.reason}</span>
                </div>
              ))}
            </div>
          )}

          {scheduleResult.conflicts?.length > 0 && (
            <div className="conflict-list">
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: "#92400E",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  marginBottom: 6,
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
                    {conflict.location ? ` — ${conflict.location}` : ""}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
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
              onMouseEnter={() => onHoverOption?.(option)}
              onMouseLeave={() => onHoverOption?.(null)}
              onFocus={() => onHoverOption?.(option)}
              onBlur={() => onHoverOption?.(null)}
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
            Source:{" "}
            <strong>
              {formatProviderLabel(
                scheduleResult.provider,
                scheduleResult.model
              )}
            </strong>
            . Requires approval before saving.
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
                  Approve selected time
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
