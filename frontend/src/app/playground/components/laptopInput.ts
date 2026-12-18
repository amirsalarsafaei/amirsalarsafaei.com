"use client";

/**
 * Tiny client-only event bus connecting the 3D room, laptop keys, in-scene
 * terminal, Service Mesh console, Command Palette, and HUD overlays without
 * forcing React re-renders on every event.
 */
export type LaptopKeyDetail = {
  key: string;
  char?: string;
  shift?: boolean;
  caps?: boolean;
  ctrl?: boolean;
};

export type PlaygroundViewId =
  | "default"
  | "screen"
  | "keyboard"
  | "gopher"
  | "mesh"
  | "tux"
  | "homelab"
  | "arcade"
  | "retro";

export type StudioThemeId = "emerald" | "amber" | "cyber" | "cobalt";

export interface StudioThemePalette {
  id: StudioThemeId;
  label: string;
  primary: string;
  bright: string;
  secondary: string;
  rim: string;
  keyHue: number;
  wallWash: string;
}

export const STUDIO_THEMES: Record<StudioThemeId, StudioThemePalette> = {
  emerald: {
    id: "emerald",
    label: "Emerald",
    primary: "#2bbc8a",
    bright: "#5ef2c2",
    secondary: "#4fc3f7",
    rim: "#4fd8b0",
    keyHue: 0.51,
    wallWash: "#2b8372",
  },
  amber: {
    id: "amber",
    label: "Amber",
    primary: "#f59e0b",
    bright: "#ffd36e",
    secondary: "#fb7185",
    rim: "#f59e0b",
    keyHue: 0.09,
    wallWash: "#8a5318",
  },
  cyber: {
    id: "cyber",
    label: "Cyber",
    primary: "#a855f7",
    bright: "#e879f9",
    secondary: "#38bdf8",
    rim: "#c084fc",
    keyHue: 0.78,
    wallWash: "#5b2a86",
  },
  cobalt: {
    id: "cobalt",
    label: "Cobalt",
    primary: "#3b82f6",
    bright: "#7dd3fc",
    secondary: "#34d399",
    rim: "#60a5fa",
    keyHue: 0.59,
    wallWash: "#1e4b8a",
  },
};

export const STUDIO_THEME_ORDER: StudioThemeId[] = [
  "emerald",
  "amber",
  "cyber",
  "cobalt",
];

type Listener<T> = (detail: T) => void;

const bus = typeof window !== "undefined" ? new EventTarget() : null;

let currentTheme: StudioThemeId = "emerald";

export function getStudioTheme(): StudioThemeId {
  return currentTheme;
}

export function emitStudioTheme(theme: StudioThemeId) {
  currentTheme = theme;
  bus?.dispatchEvent(
    new CustomEvent<StudioThemeId>("studio-theme", { detail: theme }),
  );
}

export function onStudioTheme(listener: Listener<StudioThemeId>): () => void {
  if (!bus) return () => {};
  const handler = (event: Event) =>
    listener((event as CustomEvent<StudioThemeId>).detail);
  bus.addEventListener("studio-theme", handler);
  return () => bus.removeEventListener("studio-theme", handler);
}

export function emitMeshChaos() {
  bus?.dispatchEvent(new Event("mesh-chaos"));
}

export function onMeshChaos(listener: () => void): () => void {
  if (!bus) return () => {};
  bus.addEventListener("mesh-chaos", listener);
  return () => bus.removeEventListener("mesh-chaos", listener);
}

export function emitLaptopKey(detail: LaptopKeyDetail) {
  bus?.dispatchEvent(new CustomEvent<LaptopKeyDetail>("key", { detail }));
}

export function onLaptopKey(listener: Listener<LaptopKeyDetail>): () => void {
  if (!bus) return () => {};
  const handler = (event: Event) =>
    listener((event as CustomEvent<LaptopKeyDetail>).detail);
  bus.addEventListener("key", handler);
  return () => bus.removeEventListener("key", handler);
}

export function emitLaptopFocus(focused = true) {
  bus?.dispatchEvent(new CustomEvent<boolean>("focus", { detail: focused }));
}

export function onLaptopFocus(listener: Listener<boolean>): () => void {
  if (!bus) return () => {};
  const handler = (event: Event) =>
    listener((event as CustomEvent<boolean>).detail);
  bus.addEventListener("focus", handler);
  return () => bus.removeEventListener("focus", handler);
}

export function emitRunCommand(command: string) {
  bus?.dispatchEvent(new CustomEvent<string>("run-command", { detail: command }));
}

export function onRunCommand(listener: Listener<string>): () => void {
  if (!bus) return () => {};
  const handler = (event: Event) =>
    listener((event as CustomEvent<string>).detail);
  bus.addEventListener("run-command", handler);
  return () => bus.removeEventListener("run-command", handler);
}

export function emitCameraView(view: PlaygroundViewId) {
  bus?.dispatchEvent(
    new CustomEvent<PlaygroundViewId>("camera-view", { detail: view }),
  );
}

export function onCameraView(listener: Listener<PlaygroundViewId>): () => void {
  if (!bus) return () => {};
  const handler = (event: Event) =>
    listener((event as CustomEvent<PlaygroundViewId>).detail);
  bus.addEventListener("camera-view", handler);
  return () => bus.removeEventListener("camera-view", handler);
}

export function emitOpenGame(game: "snake") {
  bus?.dispatchEvent(new CustomEvent<"snake">("open-game", { detail: game }));
}

export function onOpenGame(listener: Listener<"snake">): () => void {
  if (!bus) return () => {};
  const handler = (event: Event) =>
    listener((event as CustomEvent<"snake">).detail);
  bus.addEventListener("open-game", handler);
  return () => bus.removeEventListener("open-game", handler);
}

/** True when the real terminal <input> owns focus, so native typing is enough. */
export function isLaptopTerminalFocused(): boolean {
  if (typeof document === "undefined") return false;
  const active = document.activeElement;
  return !!active && active.hasAttribute("data-laptop-terminal");
}

/** True when a non-terminal interactive element or modal owns focus. */
export function isExternalUiFocused(target?: EventTarget | null): boolean {
  if (typeof document === "undefined") return false;
  if (document.querySelector('[role="dialog"]')) return true;
  const el =
    target instanceof HTMLElement
      ? target
      : document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
  if (!el || el.hasAttribute("data-laptop-terminal")) return false;
  const tag = el.tagName;
  if (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    tag === "BUTTON" ||
    tag === "A"
  ) {
    return true;
  }
  return el.isContentEditable;
}

// Reference-counted pointer cursor so adjacent 3D meshes (e.g. moving directly
// from KeyA to KeyS, or across clickable room props) never clobber each other.
let pointerCount = 0;

export function pushPointerCursor() {
  if (typeof document === "undefined") return;
  pointerCount += 1;
  if (pointerCount === 1) {
    document.body.style.cursor = "pointer";
  }
}

export function popPointerCursor() {
  if (typeof document === "undefined") return;
  pointerCount = Math.max(0, pointerCount - 1);
  if (pointerCount === 0) {
    document.body.style.cursor = "";
  }
}

export function resetPointerCursor() {
  if (typeof document === "undefined") return;
  pointerCount = 0;
  document.body.style.cursor = "";
}

// Synthesized low-profile mechanical keyswitch "thock" via Web Audio API.
// Opt-in via the HUD toggle so the page stays silent by default.
let soundEnabled = false;
let audioCtx: AudioContext | null = null;

export function isKeySoundEnabled(): boolean {
  return soundEnabled;
}

export function setKeySoundEnabled(next: boolean) {
  soundEnabled = next;
}

export function playKeyClick(pitchOffset = 0) {
  if (!soundEnabled || typeof window === "undefined") return;
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) return;
    if (!audioCtx) audioCtx = new AudioCtor();
    if (audioCtx.state === "suspended") {
      void audioCtx.resume();
    }

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "triangle";
    const baseFreq = 190 + pitchOffset * 32 + (Math.random() - 0.5) * 18;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.032);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.038);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.042);
  } catch {
    // Ignore audio context restrictions.
  }
}
