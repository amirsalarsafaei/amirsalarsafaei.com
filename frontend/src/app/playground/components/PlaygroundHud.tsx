"use client";

import React, { memo, useEffect, useRef, useState } from "react";
import Link from "next/link";
import copy from "copy-to-clipboard";
import {
  FaTerminal,
  FaGamepad,
  FaChevronUp,
  FaChevronDown,
  FaExpandAlt,
  FaUndo,
  FaBolt,
  FaCheck,
} from "react-icons/fa";
import {
  STUDIO_THEMES,
  type PlaygroundViewId,
  type StudioThemeId,
} from "./laptopInput";

interface PlaygroundHudProps {
  activeView: string;
  laptopPowered: boolean;
  theme: StudioThemeId;
  onViewChange: (view: PlaygroundViewId) => void;
  onOpenSnake: () => void;
  onExpandTerminal: () => void;
  onRunStack: () => void;
  onInjectChaos: () => void;
}

type StationMeta = {
  tag: string;
  title: string;
  detail: string;
  action?: {
    label: string;
    kind: "link" | "expand" | "stack" | "reset" | "chaos";
    href?: string;
  };
};

const STATION_META: Record<string, StationMeta> = {
  default: {
    tag: "01 · WORKSPACE",
    title: "Interactive 3D Lab",
    detail:
      "Next.js 15 · R3F WebGL · Rust Tonic gRPC-Web · Go SSH TUI. Click any prop, press 1–8, or ⌘K.",
  },
  screen: {
    tag: "02 · TERMINAL",
    title: "ROG G14 · POSIX Shell",
    detail:
      "Virtual FS, pipes, globs & redirects. Try: stack, htop, chaos, theme cyber, cam mesh, snake.",
    action: { label: "Expand 2D", kind: "expand" },
  },
  keyboard: {
    tag: "03 · INPUT",
    title: "85-Key Tactile Matrix",
    detail:
      "Per-keycap raycasting + flood-fill emissive legend mask. Click 3D keys or type on your keyboard.",
  },
  gopher: {
    tag: "04 · SYSTEMS",
    title: "Go & Rust Engineering",
    detail:
      "Tier-0 Auth & PII @ Divar · grpc-go · OPA/Envoy · sqlc-pgx-monitoring.",
    action: { label: "About & CV →", kind: "link", href: "/aboutme" },
  },
  mesh: {
    tag: "05 · TOPOLOGY",
    title: "Tier-0 Service Mesh",
    detail:
      "Live Envoy → OPA (<5ms) → Auth → gRPC → PG-16 simulator. Inject a fault to watch failover routing.",
    action: { label: "Inject Fault", kind: "chaos" },
  },
  tux: {
    tag: "06 · LINUX",
    title: "NixOS & Systems",
    detail:
      "Reproducible NixOS flake setups, Hyprland, Neovim, and low-level networking.",
    action: { label: "Read Blogs →", kind: "link", href: "/blogs" },
  },
  homelab: {
    tag: "07 · INFRA",
    title: "Self-Hosted Homelab",
    detail:
      "Docker Compose stack powering this site: Rust Tonic gRPC, PostgreSQL 16, Next.js & Go SSH TUI.",
    action: { label: "$ stack", kind: "stack" },
  },
  arcade: {
    tag: "08 · ARCADE",
    title: "3D CRT Snake Cabinet",
    detail:
      "Play Snake live on the 3D CRT screen. Use Arrows or WASD to steer, Space to start, P to pause, Esc to step back.",
    action: { label: "Exit [Esc]", kind: "reset" },
  },
  custom: {
    tag: "FREE ORBIT",
    title: "Custom Camera",
    detail: "Drag to orbit · scroll to zoom · right-drag to pan · press R to reset.",
    action: { label: "Reset [R]", kind: "reset" },
  },
};

function useFps() {
  const [fps, setFps] = useState<number>(60);

  useEffect(() => {
    let raf = 0;
    let frames = 0;
    let lastSample = performance.now();

    const stop = () => {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };

    const tick = (now: number) => {
      frames += 1;
      const elapsed = now - lastSample;
      if (elapsed >= 600) {
        const measured = Math.round((frames * 1000) / elapsed);
        setFps(Math.min(240, Math.max(1, measured)));
        frames = 0;
        lastSample = now;
      }
      raf = requestAnimationFrame(tick);
    };

    const sync = () => {
      if (window.innerWidth <= 960) {
        stop();
      } else if (!raf) {
        frames = 0;
        lastSample = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };

    sync();
    window.addEventListener("resize", sync);
    return () => {
      window.removeEventListener("resize", sync);
      stop();
    };
  }, []);

  return fps;
}

function FpsBadge() {
  const fps = useFps();
  return (
    <span className="hud-fps" title="Live WebGL frame rate">
      {fps} fps
    </span>
  );
}

function PlaygroundHud({
  activeView,
  laptopPowered,
  theme,
  onViewChange,
  onOpenSnake,
  onExpandTerminal,
  onRunStack,
  onInjectChaos,
}: PlaygroundHudProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [sshCopied, setSshCopied] = useState(false);
  const sshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isQuietView =
    activeView === "screen" ||
    activeView === "keyboard" ||
    activeView === "arcade";
  const station = STATION_META[activeView] ?? STATION_META.default;
  const palette = STUDIO_THEMES[theme];

  useEffect(() => {
    return () => {
      if (sshTimerRef.current) clearTimeout(sshTimerRef.current);
    };
  }, []);

  const handleCopySsh = () => {
    copy("ssh ssh.amirsalarsafaei.com");
    setSshCopied(true);
    if (sshTimerRef.current) clearTimeout(sshTimerRef.current);
    sshTimerRef.current = setTimeout(() => {
      setSshCopied(false);
      sshTimerRef.current = null;
    }, 1800);
  };

  return (
    <div
      className={`playground-hud${isQuietView ? " playground-hud--quiet" : ""}`}
    >
      <aside className="hud-card hud-identity" aria-label="Engineer overview">
        <div className="hud-identity__top">
          <div className="hud-status">
            <span
              className={`hud-dot${laptopPowered ? " is-live" : " is-sleep"}`}
              style={
                laptopPowered
                  ? {
                      background: palette.bright,
                      boxShadow: `0 0 10px ${palette.primary}`,
                    }
                  : undefined
              }
              aria-hidden
            />
            <span>{laptopPowered ? "online" : "standby"}</span>
            <span className="hud-sep" aria-hidden>
              ·
            </span>
            <span className="hud-host">amirsalarsafaei.com</span>
          </div>
          <button
            type="button"
            className="hud-collapse"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand overview" : "Collapse overview"}
            title={collapsed ? "Expand" : "Minimize"}
          >
            {collapsed ? <FaChevronDown /> : <FaChevronUp />}
          </button>
        </div>

        {!collapsed && (
          <>
            <p className="hud-role">
              <strong>AmirSalar Safaei</strong> — Technical Team Lead ·
              Distributed Systems &amp; Security
            </p>
            <div className="hud-links">
              <Link href="/aboutme" className="hud-pill hud-pill--primary">
                About &amp; CV →
              </Link>
              <button
                type="button"
                className="hud-pill"
                onClick={handleCopySsh}
                title="Copy: ssh ssh.amirsalarsafaei.com"
              >
                {sshCopied ? <FaCheck aria-hidden /> : <FaTerminal aria-hidden />}
                <span>{sshCopied ? "Copied SSH!" : "SSH TUI"}</span>
              </button>
              <button
                type="button"
                className="hud-pill"
                onClick={onInjectChaos}
                title="Trigger live failover on the 3D Service Mesh"
              >
                <FaBolt aria-hidden />
                <span>Chaos</span>
              </button>
              <button
                type="button"
                className="hud-pill"
                onClick={onOpenSnake}
                title="Play Snake (or type 'snake' in the laptop)"
              >
                <FaGamepad aria-hidden />
                <span>./snake</span>
              </button>
            </div>
          </>
        )}
      </aside>

      <aside className="hud-card hud-inspector" aria-label="Scene telemetry">
        <div className="hud-inspector__top">
          <span className="hud-tag">{station.tag}</span>
          <FpsBadge />
        </div>
        <div className="hud-inspector__title">{station.title}</div>
        <p className="hud-inspector__detail">{station.detail}</p>
        {station.action && (
          <div className="hud-inspector__actions">
            {station.action.kind === "link" && station.action.href && (
              <Link href={station.action.href} className="hud-pill">
                {station.action.label}
              </Link>
            )}
            {station.action.kind === "expand" && (
              <button
                type="button"
                className="hud-pill hud-pill--primary"
                onClick={onExpandTerminal}
              >
                <FaExpandAlt aria-hidden />
                <span>{station.action.label}</span>
              </button>
            )}
            {station.action.kind === "stack" && (
              <button
                type="button"
                className="hud-pill hud-pill--primary"
                onClick={onRunStack}
              >
                <FaTerminal aria-hidden />
                <span>{station.action.label}</span>
              </button>
            )}
            {station.action.kind === "chaos" && (
              <button
                type="button"
                className="hud-pill hud-pill--primary"
                onClick={onInjectChaos}
              >
                <FaBolt aria-hidden />
                <span>{station.action.label}</span>
              </button>
            )}
            {station.action.kind === "reset" && (
              <button
                type="button"
                className="hud-pill"
                onClick={() => onViewChange("default")}
              >
                <FaUndo aria-hidden />
                <span>{station.action.label}</span>
              </button>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}

export default memo(PlaygroundHud);
