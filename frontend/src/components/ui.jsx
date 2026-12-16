import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle,
  Info,
  Loader2,
  X,
} from "lucide-react";

export function InfoTip({ label, text }) {
  const [open, setOpen] = useState(false);

  return (
    <span className={`info-tip ${open ? "open" : ""}`}>
      <button
        type="button"
        className="info-tip-btn"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        onBlur={() => setOpen(false)}
      >
        <Info size={13} />
      </button>
      <span className="info-tip-popover" role="tooltip">
        {text}
      </span>
    </span>
  );
}

export function StatusText({ label, tone = "green" }) {
  const textToneClass =
    tone === "amber"
      ? "warn"
      : tone === "red"
      ? "danger"
      : tone === "neutral"
      ? "muted"
      : "";

  return (
    <span className={`status-inline ${textToneClass}`}>
      <span className={`status-dot ${tone}`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function EmptyState({ icon: Icon, title, description, actions }) {
  return (
    <div className="empty-state">
      {Icon && (
        <div className="empty-state-icon" aria-hidden="true">
          <Icon size={16} />
        </div>
      )}
      {title && <div className="empty-state-title">{title}</div>}
      {description && <div className="empty-state-desc">{description}</div>}
      {actions && <div className="empty-state-actions">{actions}</div>}
    </div>
  );
}

export function RollingNumber({
  value,
  prefix = "",
  suffix = "",
  format = true,
  className = "",
}) {
  const numericTarget = Number(value);
  const isValidNumber = Number.isFinite(numericTarget);
  const [displayValue, setDisplayValue] = useState(
    isValidNumber ? numericTarget : value
  );
  const [ticking, setTicking] = useState(false);
  const prevTargetRef = useRef(isValidNumber ? numericTarget : 0);

  useEffect(() => {
    if (!isValidNumber) return undefined;

    const fromValue = prevTargetRef.current;
    if (fromValue === numericTarget) return undefined;

    prevTargetRef.current = numericTarget;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let rafId = null;
    let tickTimerId = null;

    if (prefersReducedMotion) {
      rafId = requestAnimationFrame(() => {
        setDisplayValue(numericTarget);
      });
      return () => {
        if (rafId !== null) cancelAnimationFrame(rafId);
      };
    }

    const duration = 260;
    let startTime = null;

    const animate = (now) => {
      if (startTime === null) {
        startTime = now;
        setTicking(true);
      }
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextVal = Math.round(fromValue + (numericTarget - fromValue) * eased);
      setDisplayValue(nextVal);

      if (progress < 1) {
        rafId = requestAnimationFrame(animate);
      } else {
        setDisplayValue(numericTarget);
        tickTimerId = setTimeout(() => setTicking(false), 80);
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (tickTimerId !== null) clearTimeout(tickTimerId);
    };
  }, [numericTarget, isValidNumber]);

  const formatted = !isValidNumber
    ? displayValue
    : format
    ? Number(displayValue).toLocaleString()
    : String(displayValue);

  return (
    <span
      className={`rolling-number tabular-nums ${
        ticking ? "rolling-number--tick" : ""
      } ${className}`.trim()}
    >
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

export function CardProgressBar({ active }) {
  if (!active) return null;

  return (
    <div className="card-progress-track" aria-hidden="true">
      <div className="card-progress-bar" />
    </div>
  );
}

export function ThinkingBar({ message, steps = null }) {
  const [activeIdx, setActiveIdx] = useState(0);
  const stepCount = Array.isArray(steps) ? steps.length : 0;

  useEffect(() => {
    if (stepCount <= 1) return undefined;

    const timerId = setInterval(() => {
      setActiveIdx((prev) => (prev < stepCount - 1 ? prev + 1 : prev));
    }, 480);

    return () => clearInterval(timerId);
  }, [stepCount]);

  if (stepCount > 0) {
    return (
      <div className="thinking-bar" role="status">
        <span className="thinking-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        <div className="thinking-steps">
          {steps.map((label, idx) => {
            const stateClass =
              idx < activeIdx ? "done" : idx === activeIdx ? "active" : "";
            return (
              <span key={label} className={`thinking-step ${stateClass}`}>
                {idx > 0 && (
                  <span className="thinking-step-sep" aria-hidden="true">
                    /
                  </span>
                )}
                {idx < activeIdx && (
                  <Check size={11} className="thinking-step-check" />
                )}
                <span>{label}</span>
              </span>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="thinking-bar" role="status">
      <span className="thinking-dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span>{message}</span>
    </div>
  );
}

export function ToastStack({ toasts, onDismiss }) {
  if (!toasts.length) return null;

  return (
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
              <AlertTriangle size={15} color="#DC2626" />
            ) : (
              <CheckCircle size={15} color="#059669" />
            )}
            <span>{toast.message}</span>
          </span>

          <button
            type="button"
            className="toast-close"
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  busy = false,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!open) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !busy) {
        onCancel();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="confirm-modal-title" className="modal-title">
          {title}
        </h2>
        <p className="modal-body">{description}</p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onCancel}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? (
              <>
                <Loader2 size={13} className="spin" />
                Resetting...
              </>
            ) : (
              confirmLabel
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
