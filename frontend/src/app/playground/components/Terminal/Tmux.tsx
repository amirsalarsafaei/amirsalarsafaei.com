import { useEffect, useState } from "react";
import { Terminal } from "./Terminal";
import cv from "./CV";

import "./tmux.scss";

type TmuxTab = "bash" | "cv" | "notes";

const TABS: { id: TmuxTab; index: number; label: string }[] = [
  { id: "bash", index: 0, label: "bash" },
  { id: "cv", index: 1, label: "cv" },
  { id: "notes", index: 2, label: "notes" },
];

const QUICK_NOTES = `# amirsalar@laptop — quick guide

## Try in 0:bash
  cat cv                     read the full updated resume
  stack                      architecture of this site (Next + Rust + Go)
  chaos                      inject live failover into the 3D Service Mesh
  theme cyber                recolor room lighting (emerald|amber|cyber|cobalt)
  htop / ping divar.ir       process & latency diagnostics
  cam mesh                   fly the 3D camera from inside the shell
  snake                      launch the arcade Snake mini-game
  neofetch / help            system vanity & all commands

## Room Shortcuts (when terminal is unfocused — press Esc)
  1..8                       Room · Screen · Keys · Gopher · Mesh · Tux · Lab · Arcade
  /                          focus laptop terminal
  R                          reset camera to establishing view
  ⌘K / Ctrl+K                global command palette anywhere on the site

## Live SSH Terminal
  ssh ssh.amirsalarsafaei.com

  The real site runs as an interactive Bubble Tea TUI over SSH.
`;

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

// Isolated in its own component so ticks do not re-render scrollback.
// When the 3D laptop is zoomed out, update once per minute instead of 1Hz so
// WebKit does not re-rasterize the 1225x780 CSS3D layer every second.
function Clock({ live }: { live: boolean }) {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), live ? 1000 : 30000);
    return () => clearInterval(timer);
  }, [live]);

  return (
    <span className="tmux-status-item">
      {live
        ? `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
        : `${pad(now.getHours())}:${pad(now.getMinutes())}`}
    </span>
  );
}

export default function Tmux({
  focused,
  isFocusedView = false,
  isExpanded = false,
  onZoomScreen,
  onExpandTerminal,
}: {
  focused: boolean;
  isFocusedView?: boolean;
  isExpanded?: boolean;
  onZoomScreen?: () => void;
  onExpandTerminal?: () => void;
}) {
  const [activeTab, setActiveTab] = useState<TmuxTab>("bash");

  const activeMeta = TABS.find((t) => t.id === activeTab) ?? TABS[0];

  return (
    <div className="tmux">
      <div
        className="tmux-bar tmux-bar--top"
        role="tablist"
        aria-label="tmux windows"
      >
        <span className="tmux-session">amirsalar@laptop</span>
        {TABS.map((tab) => {
          const isActive = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`tmux-tab${isActive ? " tmux-tab--active" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                setActiveTab(tab.id);
              }}
            >
              {tab.index}:{tab.label}
              {isActive ? "*" : "-"}
            </button>
          );
        })}
        <span className="tmux-spacer" />
        {!isExpanded && !isFocusedView && onZoomScreen && (
          <button
            type="button"
            className="tmux-action"
            onClick={(e) => {
              e.stopPropagation();
              onZoomScreen();
            }}
            title="Zoom camera to screen"
          >
            zoom
          </button>
        )}
        {onExpandTerminal && (
          <button
            type="button"
            className="tmux-action"
            onClick={(e) => {
              e.stopPropagation();
              onExpandTerminal();
            }}
            title={isExpanded ? "Return to 3D room" : "Open 2D fullscreen terminal"}
          >
            {isExpanded ? "close [esc]" : "expand ⤢"}
          </button>
        )}
        <span className="tmux-badge">POSIX</span>
      </div>

      <div className="pane">
        <div
          className="tmux-panel"
          style={{ display: activeTab === "bash" ? "flex" : "none" }}
        >
          <Terminal focused={focused && activeTab === "bash"} />
        </div>
        {activeTab === "cv" && (
          <div className="tmux-viewer">
            <pre>{cv}</pre>
          </div>
        )}
        {activeTab === "notes" && (
          <div className="tmux-viewer">
            <pre>{QUICK_NOTES}</pre>
          </div>
        )}
      </div>

      <div className="tmux-bar tmux-bar--bottom" aria-hidden>
        <span className="tmux-status-session">[amirsalar]</span>
        <span className="tmux-tab tmux-tab--active">
          {activeMeta.index}:{activeMeta.label}*
        </span>
        <span className="tmux-spacer" />
        <span className="tmux-status-item">
          {focused ? "INSERT" : "NAV · click to type"}
        </span>
        <span className="tmux-status-item">tty1</span>
        <Clock live={focused || isFocusedView || isExpanded} />
      </div>
    </div>
  );
}
