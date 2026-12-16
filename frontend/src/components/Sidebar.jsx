import {
  Activity,
  Calendar,
  ChevronDown,
  ChevronRight,
  Command,
  LayoutDashboard,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Ticket,
} from "lucide-react";
import { InfoTip } from "./ui.jsx";

export function Sidebar({
  division,
  setDivision,
  activeView,
  setActiveView,
  pendingCount,
  demoMenuOpen,
  setDemoMenuOpen,
  runningScenario,
  initialLoading,
  onRunScenario,
  onRequestReset,
  onOpenPalette,
  resetting,
  apiStatusTone,
  apiStatusLabel,
}) {
  const navItems = [
    {
      id: "approvals",
      label: "Today",
      icon: LayoutDashboard,
      count: pendingCount,
    },
    { id: "compliance", label: "Compliance", icon: ShieldCheck, count: 0 },
    { id: "scheduling", label: "Scheduling", icon: Calendar, count: 0 },
    { id: "ticketing", label: "Ticketing", icon: Ticket, count: 0 },
    { id: "activity", label: "Activity & trace", icon: Activity, count: 0 },
  ];

  return (
    <aside className="sidebar" aria-label="Workspace navigation">
      <div className="sidebar-top">
        <div className="brand">
          <div className="brand-left">
            <div className="brand-mark">
              <ShieldCheck size={14} />
            </div>
            <span className="brand-title">Athletics OS</span>
          </div>
        </div>

        <div className="sidebar-tier-row">
          <div className="sidebar-select-wrap">
            <select
              className="sidebar-select"
              aria-label="Division tier"
              value={division}
              onChange={(event) => setDivision(event.target.value)}
            >
              <option value="DI">DI Enterprise</option>
              <option value="DIII">DII/III Turnkey</option>
            </select>
            <ChevronDown size={13} className="sidebar-select-chevron" />
          </div>
          <InfoTip
            label="About DI vs DII/III tiering"
            text="DI Enterprise includes NIL tracking and smart ticket yield; DII/III Turnkey shows core compliance and scheduling."
          />
        </div>

        <div className="sidebar-section">
          <div className="sidebar-section-label">Workspace</div>
          <nav className="sidebar-nav" aria-label="Sections">
            {navItems.map((item) => {
              const IconComponent = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item ${isActive ? "active" : ""}`}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setActiveView(item.id)}
                >
                  <span className="nav-item-label">
                    <IconComponent size={15} />
                    <span>{item.label}</span>
                  </span>
                  {item.count > 0 && (
                    <span key={item.count} className="nav-count nav-count--pop">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      <div className="sidebar-footer">
        <div className="sidebar-section-label">Sandbox</div>
        <button
          type="button"
          className="demo-menu-toggle"
          onClick={onOpenPalette}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Command size={12} />
            <span>Command menu</span>
          </span>
          <kbd className="sidebar-kbd">⌘K</kbd>
        </button>

        <button
          type="button"
          className="demo-menu-toggle"
          aria-expanded={demoMenuOpen}
          onClick={() => setDemoMenuOpen((prev) => !prev)}
        >
          <span>Demo scenarios</span>
          {demoMenuOpen ? (
            <ChevronDown size={14} />
          ) : (
            <ChevronRight size={14} />
          )}
        </button>

        {demoMenuOpen && (
          <div className="demo-menu-list">
            <button
              type="button"
              className="demo-menu-item"
              disabled={runningScenario !== null || initialLoading}
              onClick={() => onRunScenario("limit")}
            >
              {runningScenario === "limit" && (
                <Loader2 size={12} className="spin" />
              )}
              <span>1. Trigger 20h limit</span>
            </button>
            <button
              type="button"
              className="demo-menu-item"
              disabled={runningScenario !== null || initialLoading}
              onClick={() => onRunScenario("clash")}
            >
              {runningScenario === "clash" && (
                <Loader2 size={12} className="spin" />
              )}
              <span>2. Simulate class clash</span>
            </button>
            <button
              type="button"
              className="demo-menu-item"
              disabled={runningScenario !== null || initialLoading}
              onClick={() => onRunScenario("surge")}
            >
              {runningScenario === "surge" && (
                <Loader2 size={12} className="spin" />
              )}
              <span>3. Simulate ticket surge</span>
            </button>
          </div>
        )}

        <div className="sidebar-footer-row">
          <span className="sidebar-api-label">
            <span className={`status-dot ${apiStatusTone}`} aria-hidden="true" />
            <span>{apiStatusLabel}</span>
          </span>
          <button
            type="button"
            className="sidebar-reset-btn"
            onClick={onRequestReset}
            disabled={resetting}
          >
            {resetting ? (
              <Loader2 size={12} className="spin" />
            ) : (
              <RotateCcw size={12} />
            )}
            <span>{resetting ? "Resetting" : "Reset"}</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
