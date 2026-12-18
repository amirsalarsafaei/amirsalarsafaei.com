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
  neofetch                   system vanity
  ls -la                     explore the virtual filesystem
  grep -rn "Divar" ~/cv      pipes, globs, redirects all work
  cowsay "hi from 3D"        important productivity tool
  help                       list every built-in command

## Live SSH Terminal
  ssh ssh.amirsalarsafaei.com

  The real site runs as an interactive Bubble Tea TUI over SSH
  (also accessible in-browser on the /terminal page).
`;

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

// Isolated in its own component so 1Hz ticks do not re-render scrollback.
function Clock() {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <span className="tmux-status-item">
      {pad(now.getHours())}:{pad(now.getMinutes())}:{pad(now.getSeconds())}
    </span>
  );
}

export default function Tmux({ focused }: { focused: boolean }) {
  const [activeTab, setActiveTab] = useState<TmuxTab>("bash");

  const activeMeta = TABS.find((t) => t.id === activeTab) ?? TABS[0];

  return (
    <div className="tmux">
      <div className="tmux-bar tmux-bar--top" role="tablist" aria-label="tmux windows">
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
        <span className="tmux-status-item">tty1</span>
        <Clock />
      </div>
    </div>
  );
}
