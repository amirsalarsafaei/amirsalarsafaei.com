"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import copy from "copy-to-clipboard";
import {
  FaSearch,
  FaCube,
  FaTerminal,
  FaBookOpen,
  FaUserAstronaut,
  FaFilePdf,
  FaGithub,
  FaLinkedin,
  FaProjectDiagram,
  FaBolt,
  FaGamepad,
  FaRegCopy,
  FaPalette,
  FaServer,
  FaDesktop,
  FaKeyboard,
  FaCode,
  FaLinux,
} from "react-icons/fa";
import {
  emitCameraView,
  emitLaptopFocus,
  emitMeshChaos,
  emitOpenGame,
  emitRunCommand,
  emitStudioTheme,
  STUDIO_THEMES,
  type PlaygroundViewId,
  type StudioThemeId,
} from "@/app/playground/components/laptopInput";
import styles from "./CommandPalette.module.scss";

export const OPEN_PALETTE_EVENT = "amir:open-command-palette";

export function openCommandPalette() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(OPEN_PALETTE_EVENT));
  }
}

interface PaletteItem {
  id: string;
  group: "Navigate" | "3D Room" | "Actions" | "Studio Theme";
  label: string;
  hint: string;
  keywords: string;
  icon: React.ReactNode;
  run: () => void;
}

export default function CommandPalette() {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isOnPlayground = pathname === "/" || pathname === "/playground";

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2000);
  }, []);

  const runOnPlayground = useCallback(
    (action: () => void) => {
      if (isOnPlayground) {
        action();
      } else {
        router.push("/");
        setTimeout(action, 450);
      }
    },
    [isOnPlayground, router],
  );

  const gotoView = useCallback(
    (view: PlaygroundViewId) => {
      runOnPlayground(() => {
        emitCameraView(view);
        if (view === "screen") emitLaptopFocus(true);
      });
    },
    [runOnPlayground],
  );

  const items = useMemo<PaletteItem[]>(() => {
    const themeItems: PaletteItem[] = (
      Object.keys(STUDIO_THEMES) as StudioThemeId[]
    ).map((id) => {
      const t = STUDIO_THEMES[id];
      return {
        id: `theme-${id}`,
        group: "Studio Theme",
        label: `Lighting: ${t.label}`,
        hint: `theme ${id}`,
        keywords: `color rgb lighting mood ${id} ${t.label}`,
        icon: (
          <span
            className={styles.themeSwatch}
            style={{
              background: t.bright,
              boxShadow: `0 0 8px ${t.primary}`,
            }}
          />
        ),
        run: () => {
          runOnPlayground(() => emitStudioTheme(id));
          showToast(`Studio theme → ${t.label}`);
        },
      };
    });

    return [
      {
        id: "nav-home",
        group: "Navigate",
        label: "3D Interactive Workspace",
        hint: "/",
        keywords: "home playground 3d room laptop",
        icon: <FaCube />,
        run: () => router.push("/"),
      },
      {
        id: "nav-about",
        group: "Navigate",
        label: "About Me & Interactive Resume",
        hint: "/aboutme",
        keywords: "cv resume bio experience divar skills",
        icon: <FaUserAstronaut />,
        run: () => router.push("/aboutme"),
      },
      {
        id: "nav-blogs",
        group: "Navigate",
        label: "Technical Blogs & Essays",
        hint: "/blogs",
        keywords: "articles writing posts rust go systems",
        icon: <FaBookOpen />,
        run: () => router.push("/blogs"),
      },
      {
        id: "nav-cv-pdf",
        group: "Navigate",
        label: "Download Resume PDF",
        hint: "/cv.pdf",
        keywords: "pdf download cv latex",
        icon: <FaFilePdf />,
        run: () => window.open("/cv.pdf", "_blank", "noopener,noreferrer"),
      },
      {
        id: "nav-github",
        group: "Navigate",
        label: "GitHub Profile",
        hint: "github.com/amirsalarsafaei",
        keywords: "open source code repos",
        icon: <FaGithub />,
        run: () =>
          window.open(
            "https://github.com/amirsalarsafaei",
            "_blank",
            "noopener,noreferrer",
          ),
      },
      {
        id: "nav-linkedin",
        group: "Navigate",
        label: "LinkedIn Profile",
        hint: "linkedin.com/in/amir-salar-safaei",
        keywords: "social career contact",
        icon: <FaLinkedin />,
        run: () =>
          window.open(
            "https://linkedin.com/in/amir-salar-safaei",
            "_blank",
            "noopener,noreferrer",
          ),
      },
      {
        id: "room-screen",
        group: "3D Room",
        label: "Focus Laptop Terminal",
        hint: "key 2",
        keywords: "cam screen bash shell type",
        icon: <FaDesktop />,
        run: () => gotoView("screen"),
      },
      {
        id: "room-keys",
        group: "3D Room",
        label: "Macro View: 85-Key ROG G14 Matrix",
        hint: "key 3",
        keywords: "cam keyboard keys rgb",
        icon: <FaKeyboard />,
        run: () => gotoView("keyboard"),
      },
      {
        id: "room-gopher",
        group: "3D Room",
        label: "Inspect Gopher & Ferris",
        hint: "key 4",
        keywords: "cam gopher ferris go rust systems",
        icon: <FaCode />,
        run: () => gotoView("gopher"),
      },
      {
        id: "room-mesh",
        group: "3D Room",
        label: "Inspect Tier-0 Service Mesh Console",
        hint: "key 5",
        keywords: "cam mesh envoy opa grpc failover cluster hologram",
        icon: <FaProjectDiagram />,
        run: () => gotoView("mesh"),
      },
      {
        id: "room-tux",
        group: "3D Room",
        label: "Inspect Linux Tux",
        hint: "key 6",
        keywords: "cam tux linux nixos systems",
        icon: <FaLinux />,
        run: () => gotoView("tux"),
      },
      {
        id: "room-homelab",
        group: "3D Room",
        label: "Inspect Self-Hosted Homelab Racks",
        hint: "key 7",
        keywords: "cam homelab server racks docker postgres",
        icon: <FaServer />,
        run: () => gotoView("homelab"),
      },
      {
        id: "room-reset",
        group: "3D Room",
        label: "Reset 3D Room Camera",
        hint: "key R",
        keywords: "cam room default wide",
        icon: <FaCube />,
        run: () => gotoView("default"),
      },
      {
        id: "act-chaos",
        group: "Actions",
        label: "Inject Service Mesh Failover Fault",
        hint: "$ chaos",
        keywords: "chaos failover outage degraded envoy opa",
        icon: <FaBolt />,
        run: () => {
          runOnPlayground(() => {
            emitCameraView("mesh");
            emitMeshChaos();
          });
          showToast("Mesh fault injected · watching failover");
        },
      },
      {
        id: "act-snake",
        group: "Actions",
        label: "Play ./snake on 3D Arcade Cabinet",
        hint: "key 8 · $ snake",
        keywords: "game play arcade cabinet snake crt 3d",
        icon: <FaGamepad />,
        run: () =>
          runOnPlayground(() => {
            emitOpenGame("snake");
          }),
      },
      {
        id: "act-stack",
        group: "Actions",
        label: "Print Site Architecture in Laptop Shell",
        hint: "$ stack",
        keywords: "architecture diagram rust nextjs grpc",
        icon: <FaTerminal />,
        run: () => {
          runOnPlayground(() => {
            emitCameraView("screen");
            emitLaptopFocus(true);
            setTimeout(() => emitRunCommand("stack"), 120);
          });
        },
      },
      {
        id: "act-copy-ssh",
        group: "Actions",
        label: "Copy SSH Command",
        hint: "ssh ssh.amirsalarsafaei.com",
        keywords: "clipboard terminal connect",
        icon: <FaRegCopy />,
        run: () => {
          copy("ssh ssh.amirsalarsafaei.com");
          showToast("Copied: ssh ssh.amirsalarsafaei.com");
        },
      },
      {
        id: "act-copy-email",
        group: "Actions",
        label: "Copy Email Address",
        hint: "amirs.s.g.o@gmail.com",
        keywords: "mail contact clipboard",
        icon: <FaRegCopy />,
        run: () => {
          copy("amirs.s.g.o@gmail.com");
          showToast("Copied: amirs.s.g.o@gmail.com");
        },
      },
      ...themeItems,
    ];
  }, [gotoView, router, runOnPlayground, showToast]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    const terms = q.split(/\s+/);
    return items.filter((item) => {
      const hay =
        `${item.label} ${item.hint} ${item.group} ${item.keywords}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  }, [items, query]);

  const safeSelected = Math.min(selected, Math.max(0, filtered.length - 1));

  useEffect(() => {
    setSelected(0);
  }, [query]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => {
          const next = !prev;
          if (next) {
            setQuery("");
            setSelected(0);
            emitLaptopFocus(false);
          }
          return next;
        });
      }
    };
    const onOpenEvent = () => {
      setQuery("");
      setSelected(0);
      emitLaptopFocus(false);
      setOpen(true);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(OPEN_PALETTE_EVENT, onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(OPEN_PALETTE_EVENT, onOpenEvent);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => inputRef.current?.focus());
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [open]);

  const execute = useCallback((item: PaletteItem | undefined) => {
    if (!item) return;
    setOpen(false);
    item.run();
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (filtered.length > 0) {
        setSelected((s) => (s + 1) % filtered.length);
      }
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (filtered.length > 0) {
        setSelected((s) => (s - 1 + filtered.length) % filtered.length);
      }
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      execute(filtered[safeSelected]);
    }
  };

  useEffect(() => {
    const container = listRef.current;
    if (!container) return;
    const active = container.querySelector<HTMLElement>(
      `[data-palette-idx="${safeSelected}"]`,
    );
    active?.scrollIntoView({ block: "nearest" });
  }, [safeSelected]);

  return (
    <>
      {open && (
        <div
          className={styles.overlay}
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
          onClick={() => setOpen(false)}
        >
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.searchRow}>
              <FaSearch className={styles.searchIcon} aria-hidden />
              <input
                ref={inputRef}
                type="text"
                className={styles.input}
                placeholder="Jump to page, 3D view, theme, or action…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                aria-label="Search commands"
              />
              <kbd className={styles.escBadge}>ESC</kbd>
            </div>

            <div ref={listRef} className={styles.list} role="listbox">
              {filtered.length === 0 ? (
                <div className={styles.empty}>
                  <FaPalette aria-hidden />
                  <span>No commands match &ldquo;{query}&rdquo;</span>
                </div>
              ) : (
                filtered.map((item, idx) => {
                  const prevGroup = idx > 0 ? filtered[idx - 1].group : null;
                  const showGroup = item.group !== prevGroup;
                  const isActive = idx === safeSelected;
                  return (
                    <React.Fragment key={item.id}>
                      {showGroup && (
                        <div className={styles.groupLabel}>{item.group}</div>
                      )}
                      <button
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        data-palette-idx={idx}
                        className={`${styles.item}${isActive ? ` ${styles.itemActive}` : ""}`}
                        onMouseEnter={() => setSelected(idx)}
                        onClick={() => execute(item)}
                      >
                        <span className={styles.itemIcon} aria-hidden>
                          {item.icon}
                        </span>
                        <span className={styles.itemLabel}>{item.label}</span>
                        <span className={styles.itemHint}>{item.hint}</span>
                      </button>
                    </React.Fragment>
                  );
                })
              )}
            </div>

            <div className={styles.footer}>
              <span>
                <kbd>↑↓</kbd> navigate · <kbd>↵</kbd> run · <kbd>esc</kbd> close
              </span>
              <span>amirsalarsafaei.com</span>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className={styles.toast} role="status" aria-live="polite">
          <span className={styles.toastDot} aria-hidden />
          <span>{toast}</span>
        </div>
      )}
    </>
  );
}
