import {
  ArrowLeft,
  BadgeDollarSign,
  Battery,
  Calendar,
  FileCheck,
  GraduationCap,
  HeartPulse,
  LayoutGrid,
  Loader2,
  MapPin,
  MessageSquare,
  Plane,
  PlayCircle,
  Send,
  ShieldCheck,
  ShoppingBag,
  Signal,
  Ticket,
  TrendingUp,
  Users,
  Wifi,
} from "lucide-react";
import {
  formatAthleteStatus,
  formatProviderLabel,
  formatShortDate,
  formatTime,
  getScheduleItemInterval,
} from "../utils/formatters.js";
import { ScheduleAssistant } from "./ScheduleAssistant.jsx";
import {
  CardProgressBar,
  InfoTip,
  RollingNumber,
  StatusText,
  ThinkingBar,
} from "./ui.jsx";

const MINI_APP_PILLARS = [
  {
    pillar: "Governance",
    apps: [
      {
        id: "compliance-status",
        label: "Compliance",
        icon: ShieldCheck,
        live: true,
        target: "compliance",
      },
      {
        id: "eligibility-vault",
        label: "Eligibility",
        fullTitle: "Eligibility Vault",
        icon: FileCheck,
        phase: "Phase 2",
        replaces: "Paper NCAA compliance binders, static PDFs, and email sign-offs.",
        summary:
          "Automated eligibility packet tracking with auditable digital Director approvals.",
      },
    ],
  },
  {
    pillar: "Athlete Ops",
    apps: [
      {
        id: "athlete-schedule",
        label: "Schedule",
        icon: Calendar,
        live: true,
        target: "athlete",
      },
      {
        id: "sports-med",
        label: "Sports Med",
        fullTitle: "Sports Med & GPS",
        icon: HeartPulse,
        phase: "Phase 2",
        replaces:
          "Siloed athletic trainer EMRs, Catapult/GPS dashboards, and spreadsheets.",
        summary:
          "Unified workload & recovery alerts integrated directly with weekly practice limits.",
      },
      {
        id: "academic-advising",
        label: "Advising",
        fullTitle: "Academic Advising",
        icon: GraduationCap,
        phase: "Phase 2",
        replaces:
          "Disconnected LMS calendars and manual tutor booking spreadsheets.",
        summary:
          "Protected class windows synced automatically with conflict detection.",
      },
    ],
  },
  {
    pillar: "Finance & NIL",
    apps: [
      {
        id: "nil-exchange",
        label: "NIL Deals",
        fullTitle: "NIL Exchange",
        icon: BadgeDollarSign,
        phase: "Phase 2",
        replaces:
          "Fragmented third-party NIL marketplaces and manual disclosure forms.",
        summary:
          "Compliant brand-deal disclosures and automated eligibility checks in one place.",
      },
      {
        id: "donor-crm",
        label: "Donor CRM",
        fullTitle: "Donor & Booster CRM",
        icon: Users,
        phase: "Phase 3",
        replaces:
          "Legacy fundraising CRMs and manual athletic fund pledge trackers.",
        summary:
          "AI-assisted donor outreach, suite ticketing, and transparent fund attribution.",
      },
      {
        id: "travel-per-diem",
        label: "Travel",
        fullTitle: "Travel & Per Diem",
        icon: Plane,
        phase: "Phase 3",
        replaces:
          "PDF charter itineraries and manual student-athlete meal stipends.",
        summary:
          "Real-time away-trip rosters, flight check-ins, and automated meal disbursements.",
      },
    ],
  },
  {
    pillar: "Fan Experience",
    apps: [
      {
        id: "unified-tickets",
        label: "Tickets",
        icon: Ticket,
        live: true,
        target: "fan",
      },
      {
        id: "fan-concierge",
        label: "Concierge",
        icon: MessageSquare,
        live: true,
        target: "fan",
      },
      {
        id: "ott-highlights",
        label: "Highlights",
        fullTitle: "OTT Highlights",
        icon: PlayCircle,
        phase: "Phase 2",
        replaces:
          "Standalone campus streaming portals and fragmented social clips.",
        summary:
          "In-app live game clips, box scores, and personalized ticket upsells.",
      },
      {
        id: "team-store",
        label: "Team Store",
        fullTitle: "Team Store",
        icon: ShoppingBag,
        phase: "Phase 3",
        replaces:
          "Separate third-party e-commerce storefronts with no fan profile sync.",
        summary:
          "One-tap team merch drops linked directly to game-day ticket holders.",
      },
    ],
  },
];

export function MobileSuperApp({
  division,
  mobileTab,
  setMobileTab,
  activeRoadmapApp,
  setActiveRoadmapApp,
  showMobileCompliance,
  setShowMobileCompliance,
  data,
  scheduleAssistantProps,
  fanMessages,
  fanLoading,
  fanQuestion,
  setFanQuestion,
  chatThreadRef,
  handleFanAsk,
  handleQuickPromptClick,
  quickPrompts,
  bookingGameId,
  repricingGameId,
  handleBookTicket,
  handleReprice,
  phoneBanner = null,
  onBannerClick = null,
  highlightedScheduleId = null,
  highlightedAthleteId = null,
  highlightedGameId = null,
  complianceScaleMax = 28,
  selectedAthleteId = "ath-3",
}) {
  const capTickPct = (20 / complianceScaleMax) * 100;

  const focusAthlete =
    data.athletes.find((a) => a.id === selectedAthleteId) ||
    [...data.athletes].sort((a, b) => b.cara_hours - a.cara_hours)[0] ||
    null;

  const athleteTimeline = data.schedule
    .filter((item) => !item.athlete_id || item.athlete_id === focusAthlete?.id)
    .sort((a, b) => {
      const startA = getScheduleItemInterval(a).start ?? 9999;
      const startB = getScheduleItemInterval(b).start ?? 9999;
      return startA - startB;
    });

  const nextEvent =
    athleteTimeline.find((item) => item.id === highlightedScheduleId) ||
    athleteTimeline[0] ||
    null;
  const handleTileClick = (app) => {
    if (app.live) {
      if (app.target === "compliance") {
        setActiveRoadmapApp(null);
        setShowMobileCompliance(true);
      } else {
        setActiveRoadmapApp(null);
        setShowMobileCompliance(false);
        setMobileTab(app.target);
      }
      return;
    }

    setShowMobileCompliance(false);
    setActiveRoadmapApp(app);
  };

  return (
    <div className="mobile-wrapper">
      <div className="phone-frame">
        {phoneBanner && (
          <button
            key={phoneBanner.id}
            type="button"
            className="phone-island-banner"
            onClick={() => onBannerClick?.(phoneBanner)}
            title="Tap to view updated screen"
          >
            <span className="phone-island-icon" aria-hidden="true">
              <ShieldCheck size={14} />
            </span>
            <span className="phone-island-copy">
              <span className="phone-island-title">{phoneBanner.title}</span>
              <span className="phone-island-body">{phoneBanner.body}</span>
            </span>
          </button>
        )}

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
          <div className="phone-title">Athletics OS</div>
          <span className="phone-division-badge">
            {division === "DI" ? "DI Enterprise" : "DII/III Turnkey"}
          </span>
        </div>

        <div className="phone-body">
          {mobileTab === "launcher" ? (
            activeRoadmapApp ? (
              <div className="miniapp-preview-sheet">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ marginBottom: 12 }}
                  onClick={() => setActiveRoadmapApp(null)}
                >
                  <ArrowLeft size={13} />
                  Back to apps
                </button>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    marginBottom: 8,
                  }}
                >
                  <strong style={{ fontSize: 15 }}>
                    {activeRoadmapApp.fullTitle || activeRoadmapApp.label}
                  </strong>
                  <span className="badge">{activeRoadmapApp.phase}</span>
                </div>

                <p
                  style={{
                    margin: 0,
                    fontSize: 12.5,
                    lineHeight: 1.5,
                    color: "var(--text-secondary)",
                  }}
                >
                  {activeRoadmapApp.summary}
                </p>

                <div className="miniapp-replaces-box">
                  <strong>Replaces legacy system:</strong>{" "}
                  {activeRoadmapApp.replaces}
                </div>
              </div>
            ) : showMobileCompliance ? (
              <div>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ marginBottom: 10 }}
                  onClick={() => setShowMobileCompliance(false)}
                >
                  <ArrowLeft size={13} />
                  Back to apps
                </button>

                <div className="mini-section-title">
                  <span>Live practice hours &amp; status</span>
                </div>

                {data.athletes.map((athlete) => {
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
                  const isSynced = highlightedAthleteId === athlete.id;

                  return (
                    <div
                      key={athlete.id}
                      className={`mini-card ${
                        isSynced ? "mini-card--synced" : ""
                      }`}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 8,
                          marginBottom: 6,
                        }}
                      >
                        <strong style={{ fontSize: 13 }}>{athlete.name}</strong>
                        <StatusText
                          label={formatAthleteStatus(athlete.status)}
                          tone={isPending ? "amber" : "green"}
                        />
                      </div>
                      <div className="cara-meta">
                        <span>{athlete.sport}</span>
                        <span>
                          <strong>{athlete.cara_hours}</strong> / 20h
                        </span>
                      </div>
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
                  );
                })}
              </div>
            ) : (
              <div>
                {MINI_APP_PILLARS.map((group) => (
                  <div key={group.pillar} className="miniapp-pillar">
                    <div className="miniapp-pillar-title">{group.pillar}</div>
                    <div className="miniapp-grid">
                      {group.apps.map((app) => {
                        const IconComponent = app.icon;
                        return (
                          <button
                            key={app.id}
                            type="button"
                            className={`miniapp-tile ${
                              app.live ? "live" : ""
                            }`}
                            onClick={() => handleTileClick(app)}
                          >
                            <span className="miniapp-icon-box">
                              <IconComponent size={20} />
                            </span>
                            <span className="miniapp-label">{app.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : mobileTab === "athlete" ? (
            <div>
              {focusAthlete && (
                <div className="athlete-summary-card">
                  <div className="athlete-summary-top">
                    <div>
                      <div className="athlete-summary-kicker">Next event</div>
                      {nextEvent ? (
                        <>
                          <div className="athlete-summary-event">
                            {nextEvent.title}
                          </div>
                          <div className="athlete-summary-meta tabular-nums">
                            {nextEvent.start_time
                              ? `${formatTime(nextEvent.start_time)} – ${formatTime(
                                  nextEvent.end_time
                                )}`
                              : nextEvent.time}{" "}
                            — {formatShortDate(nextEvent.date || "2026-12-14")} —{" "}
                            {nextEvent.location}
                          </div>
                        </>
                      ) : (
                        <div className="athlete-summary-meta">
                          No events scheduled for {formatShortDate("2026-12-14")}.
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="athlete-summary-hours">
                    <div className="cara-meta">
                      <span>
                        Weekly practice hours ({focusAthlete.name})
                      </span>
                      <span>
                        <strong>{focusAthlete.cara_hours}</strong> / 20h
                      </span>
                    </div>
                    <div className="cara-track-wrap">
                      <div className="cara-track">
                        <div
                          className={`cara-fill ${
                            focusAthlete.cara_hours >= 20
                              ? "danger"
                              : focusAthlete.cara_hours >= 17
                              ? "warn"
                              : "safe"
                          }`}
                          style={{
                            width: `${Math.min(
                              100,
                              (focusAthlete.cara_hours / complianceScaleMax) *
                                100
                            )}%`,
                          }}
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

                  {(focusAthlete.status === "HITL Pending" ||
                    highlightedScheduleId) && (
                    <div
                      className={`athlete-summary-alert ${
                        focusAthlete.status === "HITL Pending"
                          ? "warn"
                          : "synced"
                      }`}
                    >
                      {focusAthlete.status === "HITL Pending"
                        ? "Needs Director approval — weekly 20h practice limit reached."
                        : "Schedule updated — new commitment confirmed."}
                    </div>
                  )}
                </div>
              )}

              <div className="mini-section-title">
                <span>Today&apos;s team schedule</span>
                <span className="mini-section-date">
                  {formatShortDate("2026-12-14")}
                </span>
              </div>

              {athleteTimeline.length === 0 ? (
                <div className="mini-card">
                  <div className="chat-empty">No scheduled events for today.</div>
                </div>
              ) : (
                athleteTimeline.map((item) => {
                  const isSynced = highlightedScheduleId === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`mini-card ${
                        isSynced ? "mini-card--synced" : ""
                      }`}
                    >
                      <div className="mini-schedule-row">
                        <span>
                          {item.start_time
                            ? `${formatTime(item.start_time)} – ${formatTime(
                                item.end_time
                              )}`
                            : item.time}
                        </span>

                        <span className="schedule-event-type">
                          {isSynced ? "Synced" : item.type}
                        </span>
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
                  );
                })
              )}

              <div className="mini-card mini-card--relative" style={{ marginTop: 12 }}>
                <ScheduleAssistant compact {...scheduleAssistantProps} />
              </div>
            </div>
          ) : (
            <div>
              <div className="concierge-card">
                <CardProgressBar active={fanLoading} />
                <div className="concierge-header">
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <MessageSquare size={15} />
                    <span>AI Fan Concierge</span>
                  </span>
                  <InfoTip
                    label="About MCP in Fan Concierge"
                    text="Model Context Protocol lets the concierge read live games and schedules while keeping ticket booking an explicit tap."
                  />
                </div>

                <p className="concierge-subtitle">
                  Ask about upcoming games, ticket prices, seat availability, or
                  the team schedule.
                </p>

                <div className="prompt-chips">
                  {quickPrompts.map((prompt) => (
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
                      Tap a quick prompt above or ask a question below.
                    </div>
                  )}

                  {fanMessages.map((msg) => (
                    <div key={msg.id} className={`chat-row ${msg.role}`}>
                      <div className={`chat-bubble ${msg.role}`}>
                        <div>{msg.text}</div>

                        {msg.role === "ai" && (
                          <div className="chat-meta">
                            {msg.tools_executed?.length > 0 ? (
                              <>
                                <span className="mcp-badge">
                                  Gemini + MCP
                                </span>
                                <span>
                                  Tools: {msg.tools_executed.join(", ")}
                                </span>
                              </>
                            ) : (
                              <span className="mcp-badge">
                                {formatProviderLabel(msg.provider, msg.model)}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}

                  {fanLoading && (
                    <ThinkingBar
                      steps={[
                        "Querying MCP tools",
                        "Checking live inventory",
                        "Drafting reply",
                      ]}
                    />
                  )}
                </div>

                <form className="chat-form" onSubmit={handleFanAsk}>
                  <input
                    type="text"
                    className="chat-input"
                    value={fanQuestion}
                    onChange={(event) => setFanQuestion(event.target.value)}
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
                  Upcoming games &amp; ticketing
                </span>
              </div>

              {data.games.map((game) => {
                const isBooking = bookingGameId === game.id;
                const isRepricing = repricingGameId === game.id;
                const isSynced = highlightedGameId === game.id;

                return (
                  <div
                    key={game.id}
                    className={`mini-game-card ${
                      isSynced ? "mini-card--synced" : ""
                    }`}
                  >
                    <div className="mini-game-header">
                      <span>{game.matchup}</span>
                      <StatusText
                        label={
                          <RollingNumber value={game.seats_left} suffix=" left" />
                        }
                        tone="green"
                      />
                    </div>

                    <div className="mini-game-meta">
                      <span>
                        {game.date} — {game.venue}
                      </span>
                    </div>

                    <div className="mini-game-footer">
                      <span className="mini-game-price">
                        <RollingNumber value={game.current_price} prefix="$" />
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
                          "Book demo ticket"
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
                              Suggesting...
                            </>
                          ) : (
                            <>
                              <TrendingUp size={14} />
                              Suggest price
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
            onClick={() => {
              setMobileTab("athlete");
              setActiveRoadmapApp(null);
              setShowMobileCompliance(false);
            }}
          >
            <Calendar size={16} />
            <span>Athlete Hub</span>
          </button>

          <button
            type="button"
            className={`phone-nav-btn ${mobileTab === "fan" ? "active" : ""}`}
            onClick={() => {
              setMobileTab("fan");
              setActiveRoadmapApp(null);
              setShowMobileCompliance(false);
            }}
          >
            <MessageSquare size={16} />
            <span>Fan Concierge</span>
          </button>

          <button
            type="button"
            className={`phone-nav-btn ${
              mobileTab === "launcher" ? "active" : ""
            }`}
            onClick={() => {
              setMobileTab("launcher");
              setActiveRoadmapApp(null);
              setShowMobileCompliance(false);
            }}
          >
            <LayoutGrid size={16} />
            <span>Apps</span>
          </button>
        </div>

        <div className="phone-home-indicator" aria-hidden="true" />
      </div>
    </div>
  );
}
