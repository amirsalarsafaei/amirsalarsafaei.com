"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import copy from "copy-to-clipboard";
import "@xterm/xterm/css/xterm.css";
import styles from "./WebTerminal.module.scss";

const SSH_COMMAND = "ssh ssh.amirsalarsafaei.com";
const MIN_FONT_SIZE = 11;
const MAX_FONT_SIZE = 22;

function wsUrl(cols: number, rows: number): string {
  const base =
    process.env.NEXT_PUBLIC_TUISSH_WS_URL || "wss://ssh.amirsalarsafaei.com/ws";
  const sep = base.includes("?") ? "&" : "?";
  return `${base}${sep}cols=${cols}&rows=${rows}`;
}

function resolveMonoFontFamily(): string {
  if (typeof window === "undefined") {
    return "JetBrains Mono, Menlo, Consolas, monospace";
  }
  const resolved = getComputedStyle(document.documentElement)
    .getPropertyValue("--font-jetbrains")
    .trim();
  if (resolved) {
    return `${resolved}, "JetBrains Mono", Menlo, Consolas, monospace`;
  }
  return '"JetBrains Mono", Menlo, Consolas, monospace';
}

type ConnectionStatus = "connecting" | "open" | "closed";

const statusCopy: Record<ConnectionStatus, string> = {
  connecting: "connecting…",
  open: "connected",
  closed: "disconnected · reconnect",
};

const statusColor: Record<ConnectionStatus, string> = {
  connecting: "#ffcc66",
  open: "#5ef2c2",
  closed: "#ff7675",
};

// Wire protocol (must match internal/web/web.go):
//   send "i" + data    keystrokes
//   send "r" + "c,r"   resize
//   recv binary        raw terminal output
export default function WebTerminal() {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const reconnectRef = useRef<(() => void) | null>(null);
  const sendRef = useRef<((payload: string) => void) | null>(null);

  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [fontSize, setFontSize] = useState<number>(14);
  const [copied, setCopied] = useState<boolean>(false);

  const handleCopySsh = () => {
    copy(SSH_COMMAND);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const adjustFontSize = useCallback((delta: number) => {
    setFontSize((prev) =>
      Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, prev + delta)),
    );
  }, []);

  useEffect(() => {
    const term = termRef.current;
    const fit = fitRef.current;
    if (!term || !fit) return;
    term.options.fontSize = fontSize;
    try {
      fit.fit();
      sendRef.current?.(`r${term.cols},${term.rows}`);
    } catch {
      // Ignore if container is not laid out yet.
    }
  }, [fontSize]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const term = new Terminal({
      cursorBlink: true,
      allowProposedApi: true,
      fontFamily: resolveMonoFontFamily(),
      fontSize: 14,
      lineHeight: 1.25,
      scrollback: 5000,
      theme: {
        background: "#080b0a",
        foreground: "#c7d0cd",
        cursor: "#43d9ad",
        cursorAccent: "#080b0a",
        selectionBackground: "rgba(67, 217, 173, 0.25)",
        black: "#0d1311",
        red: "#ff7675",
        green: "#43d9ad",
        yellow: "#ffcc66",
        blue: "#7f5af0",
        magenta: "#b48bff",
        cyan: "#5ef2c2",
        white: "#d6deeb",
        brightBlack: "#607b96",
        brightRed: "#ff8a80",
        brightGreen: "#5ef2c2",
        brightYellow: "#ffe08a",
        brightBlue: "#9d7bff",
        brightMagenta: "#c9a6ff",
        brightCyan: "#8fffd9",
        brightWhite: "#ffffff",
      },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(container);
    termRef.current = term;
    fitRef.current = fit;

    let ws: WebSocket | null = null;
    let connectTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const send = (s: string) => {
      if (ws && ws.readyState === WebSocket.OPEN) ws.send(s);
    };
    sendRef.current = send;

    const safeFit = (): boolean => {
      try {
        fit.fit();
        return true;
      } catch {
        return false;
      }
    };

    const connect = () => {
      if (disposed) return;
      if (connectTimer) clearTimeout(connectTimer);
      if (ws) {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onclose = null;
        ws.onerror = null;
        if (
          ws.readyState === WebSocket.OPEN ||
          ws.readyState === WebSocket.CONNECTING
        ) {
          ws.close();
        }
      }

      setStatus("connecting");
      const socket = new WebSocket(wsUrl(term.cols, term.rows));
      socket.binaryType = "arraybuffer";
      ws = socket;

      connectTimer = setTimeout(() => {
        if (ws === socket && socket.readyState !== WebSocket.OPEN) {
          setStatus("closed");
        }
      }, 8000);

      socket.onopen = () => {
        if (disposed || ws !== socket) return;
        if (connectTimer) clearTimeout(connectTimer);
        setStatus("open");
        send(`r${term.cols},${term.rows}`);
        term.focus();
      };
      socket.onmessage = (e) => {
        if (disposed || ws !== socket) return;
        term.write(new Uint8Array(e.data as ArrayBuffer));
      };
      socket.onclose = () => {
        if (disposed || ws !== socket) return;
        if (connectTimer) clearTimeout(connectTimer);
        setStatus("closed");
        term.write(
          "\r\n\x1b[31m• connection closed\x1b[0m\r\n" +
            "\x1b[90m  click reconnect above, or run: \x1b[36m" +
            SSH_COMMAND +
            "\x1b[0m\r\n",
        );
      };
      socket.onerror = () => {
        if (disposed || ws !== socket) return;
        if (connectTimer) clearTimeout(connectTimer);
        setStatus("closed");
      };
    };

    reconnectRef.current = () => {
      term.clear();
      term.write("\x1b[90m• reconnecting to ssh.amirsalarsafaei.com…\x1b[0m\r\n");
      safeFit();
      connect();
    };

    const ro = new ResizeObserver(() => {
      if (disposed || !safeFit()) return;
      if (!ws) connect();
      else send(`r${term.cols},${term.rows}`);
    });
    ro.observe(container);

    // Re-fit once bundled JetBrains Mono finishes loading so cell metrics
    // match the actual glyphs rather than the fallback font.
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (disposed) return;
        term.options.fontFamily = resolveMonoFontFamily();
        if (safeFit() && ws?.readyState === WebSocket.OPEN) {
          send(`r${term.cols},${term.rows}`);
        }
      });
    }

    const dataSub = term.onData((d) => send(`i${d}`));

    return () => {
      disposed = true;
      if (connectTimer) clearTimeout(connectTimer);
      ro.disconnect();
      dataSub.dispose();
      ws?.close();
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
      reconnectRef.current = null;
      sendRef.current = null;
    };
  }, []);

  const isClosed = status === "closed";

  return (
    <div className={styles.shell}>
      <div className={styles.frame}>
        <div className={styles.toolbar}>
          <div className={styles.dots} aria-hidden>
            <span className={styles.dotClose} />
            <span className={styles.dotMin} />
            <span className={styles.dotMax} />
          </div>

          <button
            type="button"
            className={styles.sshPill}
            onClick={handleCopySsh}
            title="Copy SSH command"
          >
            <code>{copied ? "✓ copied SSH command" : SSH_COMMAND}</code>
          </button>

          <span className={styles.hints}>
            ↑↓ navigate · enter select · s shader · q quit
          </span>

          <div className={styles.actions}>
            <div className={styles.fontControls} aria-label="Terminal font size">
              <button
                type="button"
                onClick={() => adjustFontSize(-1)}
                disabled={fontSize <= MIN_FONT_SIZE}
                title="Decrease font size"
              >
                A-
              </button>
              <button
                type="button"
                onClick={() => adjustFontSize(1)}
                disabled={fontSize >= MAX_FONT_SIZE}
                title="Increase font size"
              >
                A+
              </button>
            </div>

            {isClosed ? (
              <button
                type="button"
                className={`${styles.status} ${styles.statusReconnect}`}
                style={{ color: statusColor[status] }}
                onClick={() => reconnectRef.current?.()}
                role="status"
                aria-live="polite"
                title="Reconnect session"
              >
                <span
                  aria-hidden
                  className={styles.statusDot}
                  style={{
                    background: statusColor[status],
                    boxShadow: `0 0 8px ${statusColor[status]}`,
                  }}
                />
                {statusCopy[status]}
              </button>
            ) : (
              <div
                className={styles.status}
                style={{ color: statusColor[status] }}
                role="status"
                aria-live="polite"
              >
                <span
                  aria-hidden
                  className={styles.statusDot}
                  style={{
                    background: statusColor[status],
                    boxShadow: `0 0 8px ${statusColor[status]}`,
                  }}
                />
                {statusCopy[status]}
              </div>
            )}
          </div>
        </div>

        <div ref={containerRef} className={styles.viewport} />
      </div>
    </div>
  );
}
