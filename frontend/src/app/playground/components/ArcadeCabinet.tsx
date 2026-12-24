"use client";

import { memo, useCallback, useEffect, useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { useGameStats } from "../games/GameStats";
import {
  isKeySoundEnabled,
  playKeyClick,
  popPointerCursor,
  pushPointerCursor,
  STUDIO_THEMES,
  type StudioThemeId,
} from "./laptopInput";

const MODEL_URL = "/models/sourced/ArcadeMachine/arcade-machine.glb";

// Positioned prominently on the left side of the workspace mat, clear of the
// laptop display and mascots, angled inward symmetrically with MeshConsole.
export const ARCADE_CABINET_POS: [number, number, number] = [-16.8, 0, -5.2];
export const ARCADE_CABINET_ROT: [number, number, number] = [0, 0.46, 0];
const CABINET_SCALE = 14.5;

const CANVAS_W = 512;
const CANVAS_H = 384;
const GRID_W = 20;
const GRID_H = 14;
const CELL = 22;
const PAD_X = Math.floor((CANVAS_W - GRID_W * CELL) / 2);
const PAD_Y = 44;

const TICK_MS_START = 135;
const TICK_MS_MIN = 62;
const SPEEDUP_EVERY = 4;

type Cell = { x: number; y: number };
type Direction = "up" | "down" | "left" | "right";
export type ArcadePhase =
  | "attract"
  | "ready"
  | "playing"
  | "paused"
  | "gameover";

export type ArcadeControlAction =
  | "up"
  | "down"
  | "left"
  | "right"
  | "start"
  | "pause";

export interface ArcadeHudState {
  phase: ArcadePhase;
  score: number;
  best: number;
  newBest: boolean;
}

const DIRS: Record<Direction, Cell> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const OPPOSITE: Record<Direction, Direction> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
};

const ATTRACT_PATH: Cell[] = [
  { x: 3, y: 9 },
  { x: 4, y: 9 },
  { x: 5, y: 9 },
  { x: 6, y: 9 },
  { x: 7, y: 9 },
  { x: 8, y: 9 },
  { x: 9, y: 9 },
  { x: 10, y: 9 },
  { x: 11, y: 9 },
  { x: 12, y: 9 },
  { x: 13, y: 9 },
  { x: 14, y: 9 },
  { x: 15, y: 9 },
  { x: 16, y: 9 },
  { x: 16, y: 8 },
  { x: 16, y: 7 },
  { x: 16, y: 6 },
  { x: 16, y: 5 },
  { x: 16, y: 4 },
  { x: 15, y: 4 },
  { x: 14, y: 4 },
  { x: 13, y: 4 },
  { x: 12, y: 4 },
  { x: 11, y: 4 },
  { x: 10, y: 4 },
  { x: 9, y: 4 },
  { x: 8, y: 4 },
  { x: 7, y: 4 },
  { x: 6, y: 4 },
  { x: 5, y: 4 },
  { x: 4, y: 4 },
  { x: 3, y: 4 },
  { x: 3, y: 5 },
  { x: 3, y: 6 },
  { x: 3, y: 7 },
  { x: 3, y: 8 },
];

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
};

let arcadeAudioCtx: AudioContext | null = null;

function playArcadeTone(kind: "eat" | "over" | "start") {
  if (!isKeySoundEnabled() || typeof window === "undefined") return;
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) return;
    if (!arcadeAudioCtx) arcadeAudioCtx = new AudioCtor();
    if (arcadeAudioCtx.state === "suspended") void arcadeAudioCtx.resume();

    const now = arcadeAudioCtx.currentTime;
    const osc = arcadeAudioCtx.createOscillator();
    const gain = arcadeAudioCtx.createGain();
    osc.type = kind === "over" ? "sawtooth" : "square";

    if (kind === "eat") {
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.setValueAtTime(760, now + 0.045);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.11);
      osc.connect(gain);
      gain.connect(arcadeAudioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (kind === "start") {
      osc.frequency.setValueAtTime(360, now);
      osc.frequency.setValueAtTime(540, now + 0.06);
      osc.frequency.setValueAtTime(720, now + 0.12);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.2);
      osc.connect(gain);
      gain.connect(arcadeAudioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.21);
    } else {
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.28);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.3);
      osc.connect(gain);
      gain.connect(arcadeAudioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.31);
    }
  } catch {
    // Ignore audio context restrictions.
  }
}

function initialSnake(): Cell[] {
  return [
    { x: 9, y: 7 },
    { x: 8, y: 7 },
    { x: 7, y: 7 },
    { x: 6, y: 7 },
  ];
}

function randomFood(snake: Cell[]): Cell {
  const occupied = new Set(snake.map((s) => `${s.x},${s.y}`));
  if (occupied.size >= GRID_W * GRID_H) {
    return { x: 0, y: 0 };
  }
  while (true) {
    const candidate = {
      x: Math.floor(Math.random() * GRID_W),
      y: Math.floor(Math.random() * GRID_H),
    };
    if (!occupied.has(`${candidate.x},${candidate.y}`)) return candidate;
  }
}

function createMarqueeTexture(accent: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 256, 64);
    grad.addColorStop(0, "#091713");
    grad.addColorStop(0.5, "#112b24");
    grad.addColorStop(1, "#091713");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 64);

    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 248, 56);

    ctx.font = '700 32px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = accent;
    ctx.shadowBlur = 14;
    ctx.fillStyle = "#eafff7";
    ctx.fillText("SNAKE", 128, 34);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function SnakeCrtScreen({
  accent,
  primary,
  active,
  onExit,
  onHudUpdate,
  controlSignal,
  lightRef,
  clickTriggerRef,
}: {
  accent: string;
  primary: string;
  active: boolean;
  onExit?: () => void;
  onHudUpdate?: (state: ArcadeHudState) => void;
  controlSignal?: { action: ArcadeControlAction; nonce: number } | null;
  lightRef: React.RefObject<THREE.PointLight | null>;
  clickTriggerRef: React.MutableRefObject<(() => void) | null>;
}) {
  const { bestScores, submitScore } = useGameStats();
  const bestRef = useRef(bestScores.snake ?? 0);

  const phaseRef = useRef<ArcadePhase>(active ? "ready" : "attract");
  const snakeRef = useRef<Cell[]>(initialSnake());
  const dirRef = useRef<Direction>("right");
  const dirQueueRef = useRef<Direction[]>([]);
  const foodRef = useRef<Cell>({ x: 14, y: 7 });
  const scoreRef = useRef(0);
  const newBestRef = useRef(false);
  const tickMsRef = useRef(TICK_MS_START);
  const tickAccRef = useRef(0);
  const attractStepRef = useRef(0);
  const lastDrawRef = useRef(-1);
  const lastHandledNonceRef = useRef(-1);
  const particlesRef = useRef<Particle[]>([]);
  const flashRef = useRef<{ kind: "eat" | "over"; amount: number }>({
    kind: "eat",
    amount: 0,
  });

  const accentColorObj = useMemo(() => new THREE.Color(accent), [accent]);
  const alertColorObj = useMemo(() => new THREE.Color("#ff4d6d"), []);
  const scratchColor = useMemo(() => new THREE.Color(), []);
  const gridStroke = useMemo(() => {
    const hex = primary.replace("#", "");
    const n = parseInt(hex, 16);
    if (Number.isNaN(n) || hex.length !== 6) {
      return "rgba(67, 217, 173, 0.09)";
    }
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return `rgba(${r}, ${g}, ${b}, 0.1)`;
  }, [primary]);

  const notifyHud = useCallback(() => {
    onHudUpdate?.({
      phase: phaseRef.current,
      score: scoreRef.current,
      best: Math.max(bestRef.current, scoreRef.current),
      newBest: newBestRef.current,
    });
  }, [onHudUpdate]);

  useEffect(() => {
    bestRef.current = bestScores.snake ?? 0;
    notifyHud();
  }, [bestScores.snake, notifyHud]);

  const startFreshGame = useCallback(
    (initialDir?: Direction) => {
      const fresh = initialSnake();
      snakeRef.current = fresh;
      const startDir =
        initialDir && initialDir !== "left" ? initialDir : "right";
      dirRef.current = startDir;
      dirQueueRef.current = [];
      foodRef.current = randomFood(fresh);
      scoreRef.current = 0;
      newBestRef.current = false;
      tickMsRef.current = TICK_MS_START;
      tickAccRef.current = 0;
      particlesRef.current = [];
      phaseRef.current = "playing";
      playArcadeTone("start");
      notifyHud();
    },
    [notifyHud],
  );

  const enqueueDirection = useCallback(
    (next: Direction) => {
      if (phaseRef.current === "ready" || phaseRef.current === "gameover") {
        startFreshGame(next);
        return;
      }
      if (phaseRef.current === "paused") {
        phaseRef.current = "playing";
        notifyHud();
      }
      if (phaseRef.current !== "playing") return;
      const queue = dirQueueRef.current;
      const reference = queue.length > 0 ? queue[queue.length - 1] : dirRef.current;
      if (next === reference || next === OPPOSITE[reference]) return;
      if (queue.length < 2) {
        queue.push(next);
      } else {
        queue[1] = next;
      }
    },
    [notifyHud, startFreshGame],
  );

  const togglePause = useCallback(() => {
    if (phaseRef.current === "playing") {
      phaseRef.current = "paused";
      notifyHud();
    } else if (phaseRef.current === "paused") {
      phaseRef.current = "playing";
      notifyHud();
    }
  }, [notifyHud]);

  const handlePrimaryAction = useCallback(() => {
    if (
      phaseRef.current === "ready" ||
      phaseRef.current === "gameover" ||
      phaseRef.current === "attract"
    ) {
      startFreshGame();
    } else if (phaseRef.current === "paused") {
      phaseRef.current = "playing";
      notifyHud();
    }
  }, [notifyHud, startFreshGame]);

  useEffect(() => {
    clickTriggerRef.current = handlePrimaryAction;
    return () => {
      clickTriggerRef.current = null;
    };
  }, [clickTriggerRef, handlePrimaryAction]);

  // Switch between attract mode and interactive ready state when arcade focus changes.
  useEffect(() => {
    if (active) {
      if (phaseRef.current === "attract") {
        snakeRef.current = initialSnake();
        dirRef.current = "right";
        dirQueueRef.current = [];
        foodRef.current = { x: 14, y: 7 };
        scoreRef.current = 0;
        newBestRef.current = false;
        phaseRef.current = "ready";
      }
      notifyHud();
    } else {
      phaseRef.current = "attract";
      dirQueueRef.current = [];
      notifyHud();
    }
  }, [active, notifyHud]);

  // Handle external touch/HUD D-pad signals.
  useEffect(() => {
    if (!active || !controlSignal) return;
    if (controlSignal.nonce === lastHandledNonceRef.current) return;
    lastHandledNonceRef.current = controlSignal.nonce;
    if (controlSignal.action === "start") {
      handlePrimaryAction();
    } else if (controlSignal.action === "pause") {
      togglePause();
    } else {
      enqueueDirection(controlSignal.action);
    }
  }, [active, controlSignal, enqueueDirection, handlePrimaryAction, togglePause]);

  // Auto-pause when a modal dialog opens (e.g. Command Palette) or the tab hides.
  useEffect(() => {
    if (!active) return;
    const pauseIfPlaying = () => {
      if (phaseRef.current === "playing") {
        phaseRef.current = "paused";
        notifyHud();
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") pauseIfPlaying();
    };
    if (document.querySelector('[role="dialog"]')) {
      pauseIfPlaying();
    }
    const observer = new MutationObserver(() => {
      if (document.querySelector('[role="dialog"]')) {
        pauseIfPlaying();
      }
    });
    document.addEventListener("visibilitychange", onVisibility);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["role"],
    });
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      observer.disconnect();
    };
  }, [active, notifyHud]);

  // Keyboard controls while actively focused on the 3D arcade cabinet.
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      const targetEl =
        e.target instanceof HTMLElement
          ? e.target
          : document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
      if (
        targetEl &&
        (targetEl.tagName === "INPUT" ||
          targetEl.tagName === "TEXTAREA" ||
          targetEl.tagName === "SELECT" ||
          targetEl.isContentEditable)
      ) {
        return;
      }

      const k = e.key.toLowerCase();
      if (k === "escape") {
        e.preventDefault();
        onExit?.();
        return;
      }
      if (k === "arrowup" || k === "w") {
        e.preventDefault();
        enqueueDirection("up");
      } else if (k === "arrowdown" || k === "s") {
        e.preventDefault();
        enqueueDirection("down");
      } else if (k === "arrowleft" || k === "a") {
        e.preventDefault();
        enqueueDirection("left");
      } else if (k === "arrowright" || k === "d") {
        e.preventDefault();
        enqueueDirection("right");
      } else if (k === " " || k === "enter") {
        e.preventDefault();
        handlePrimaryAction();
      } else if (k === "p") {
        e.preventDefault();
        togglePause();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, enqueueDirection, handlePrimaryAction, onExit, togglePause]);

  const { ctx, texture, overlayCanvas } = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    const context = canvas.getContext("2d");

    // Pre-render CRT scanlines + radial vignette once onto an offscreen layer.
    const overlay = document.createElement("canvas");
    overlay.width = CANVAS_W;
    overlay.height = CANVAS_H;
    const octx = overlay.getContext("2d");
    if (octx) {
      octx.fillStyle = "rgba(0, 0, 0, 0.2)";
      for (let y = 0; y < CANVAS_H; y += 3) {
        octx.fillRect(0, y, CANVAS_W, 1);
      }
      const vig = octx.createRadialGradient(
        CANVAS_W / 2,
        CANVAS_H / 2,
        CANVAS_H * 0.38,
        CANVAS_W / 2,
        CANVAS_H / 2,
        CANVAS_W * 0.62,
      );
      vig.addColorStop(0, "rgba(0, 0, 0, 0)");
      vig.addColorStop(1, "rgba(0, 0, 0, 0.42)");
      octx.fillStyle = vig;
      octx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return { ctx: context, texture: tex, overlayCanvas: overlay };
  }, []);

  // Pre-render backdrop + pixel grid whenever the theme's grid stroke changes.
  const bgCanvas = useMemo(() => {
    const bg = document.createElement("canvas");
    bg.width = CANVAS_W;
    bg.height = CANVAS_H;
    const bctx = bg.getContext("2d");
    if (bctx) {
      const boardW = GRID_W * CELL;
      const boardH = GRID_H * CELL;
      bctx.fillStyle = "#030907";
      bctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      bctx.fillStyle = "#05100c";
      bctx.fillRect(PAD_X, PAD_Y, boardW, boardH);

      bctx.strokeStyle = gridStroke;
      bctx.lineWidth = 1;
      bctx.beginPath();
      for (let x = 0; x <= GRID_W; x++) {
        bctx.moveTo(PAD_X + x * CELL + 0.5, PAD_Y);
        bctx.lineTo(PAD_X + x * CELL + 0.5, PAD_Y + boardH);
      }
      for (let y = 0; y <= GRID_H; y++) {
        bctx.moveTo(PAD_X, PAD_Y + y * CELL + 0.5);
        bctx.lineTo(PAD_X + boardW, PAD_Y + y * CELL + 0.5);
      }
      bctx.stroke();
    }
    return bg;
  }, [gridStroke]);

  const attractSnakeRef = useRef<Cell[]>(
    Array.from({ length: 9 }, () => ({ x: 0, y: 0 })),
  );

  useEffect(() => () => texture.dispose(), [texture]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1);
    const t = clock.elapsedTime;

    // Update cabinet CRT pointLight with gameplay feedback.
    if (flashRef.current.amount > 0) {
      flashRef.current.amount = Math.max(0, flashRef.current.amount - dt * 2.8);
    }
    if (lightRef.current) {
      const baseIntensity = active ? 16 : 11;
      const flicker = Math.sin(t * 5.2) * 0.45;
      const flash = flashRef.current.amount;
      lightRef.current.intensity = baseIntensity + flicker + flash * 14;
      if (flash > 0.01 && flashRef.current.kind === "over") {
        scratchColor.copy(accentColorObj).lerp(alertColorObj, flash);
        lightRef.current.color.copy(scratchColor);
      } else {
        lightRef.current.color.copy(accentColorObj);
      }
    }

    // Advance active Snake simulation at fixed tick interval.
    if (phaseRef.current === "playing") {
      tickAccRef.current += dt * 1000;
      if (tickAccRef.current >= tickMsRef.current) {
        tickAccRef.current -= tickMsRef.current;

        const nextQueued = dirQueueRef.current.shift();
        if (nextQueued && nextQueued !== OPPOSITE[dirRef.current]) {
          dirRef.current = nextQueued;
        }

        const cur = snakeRef.current;
        const head = cur[0];
        const move = DIRS[dirRef.current];
        const nextHead = { x: head.x + move.x, y: head.y + move.y };

        const hitWall =
          nextHead.x < 0 ||
          nextHead.x >= GRID_W ||
          nextHead.y < 0 ||
          nextHead.y >= GRID_H;
        const ate =
          nextHead.x === foodRef.current.x && nextHead.y === foodRef.current.y;
        // Tail cell moves out on non-eating steps, so moving into it is valid.
        const bodyToCheck = ate ? cur : cur.slice(0, -1);
        const hitSelf = bodyToCheck.some(
          (s) => s.x === nextHead.x && s.y === nextHead.y,
        );

        if (hitWall || hitSelf) {
          phaseRef.current = "gameover";
          flashRef.current = { kind: "over", amount: 1 };
          const improved = submitScore("snake", scoreRef.current);
          if (improved) {
            newBestRef.current = true;
            bestRef.current = scoreRef.current;
          }
          playArcadeTone("over");
          notifyHud();
        } else {
          const nextSnake = [nextHead, ...cur];
          if (!ate) nextSnake.pop();
          snakeRef.current = nextSnake;

          if (ate) {
            scoreRef.current += 1;
            if (scoreRef.current % SPEEDUP_EVERY === 0) {
              tickMsRef.current = Math.max(TICK_MS_MIN, tickMsRef.current - 7);
            }
            // Spawn eat spark particles at the food center.
            const fx = PAD_X + foodRef.current.x * CELL + CELL / 2;
            const fy = PAD_Y + foodRef.current.y * CELL + CELL / 2;
            for (let i = 0; i < 10; i++) {
              const angle = (Math.PI * 2 * i) / 10 + Math.random() * 0.3;
              const spd = 45 + Math.random() * 65;
              particlesRef.current.push({
                x: fx,
                y: fy,
                vx: Math.cos(angle) * spd,
                vy: Math.sin(angle) * spd,
                life: 1,
                color: i % 2 === 0 ? accent : "#ff6b81",
              });
            }
            foodRef.current = randomFood(nextSnake);
            flashRef.current = { kind: "eat", amount: 0.75 };
            playArcadeTone("eat");
            notifyHud();
          }
        }
      }
    }

    // Update eat particles in place (no per-frame array allocation).
    const particles = particlesRef.current;
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt * 2.6;
      if (p.life <= 0) {
        particles[i] = particles[particles.length - 1];
        particles.pop();
      }
    }

    // Throttle canvas repaints: 30fps when active, 5fps in idle attract mode.
    const minInterval = active ? 1 / 30 : 1 / 5;
    if (!ctx || t - lastDrawRef.current < minInterval) return;
    lastDrawRef.current = t;

    const phase = phaseRef.current;
    if (phase === "attract") {
      attractStepRef.current = (attractStepRef.current + 1) % ATTRACT_PATH.length;
    }

    const boardW = GRID_W * CELL;
    const boardH = GRID_H * CELL;

    // Blit pre-rendered CRT backdrop + pixel grid in one call.
    ctx.drawImage(bgCanvas, 0, 0);

    // Crisp outer board border
    ctx.strokeStyle = phase === "gameover" ? "rgba(255, 77, 109, 0.7)" : primary;
    ctx.lineWidth = 2;
    ctx.strokeRect(PAD_X - 1, PAD_Y - 1, boardW + 2, boardH + 2);

    // Top CRT HUD header
    const displayScore = phase === "attract" ? 42 : scoreRef.current;
    const displayBest = Math.max(bestRef.current, scoreRef.current);
    const level = Math.floor(scoreRef.current / SPEEDUP_EVERY) + 1;

    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = accent;
    ctx.fillText(`1UP  ${String(displayScore).padStart(4, "0")}`, PAD_X, 23);

    ctx.textAlign = "center";
    ctx.fillStyle = "#89a89d";
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText(
      phase === "attract" ? "DEMO" : `LVL ${level}`,
      CANVAS_W / 2,
      23,
    );

    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.textAlign = "right";
    ctx.fillStyle = "#ffcc66";
    ctx.fillText(
      `HI  ${String(displayBest).padStart(4, "0")}`,
      CANVAS_W - PAD_X,
      23,
    );

    // Select snake & food to render (attract loop vs live game).
    let renderSnake: Cell[];
    if (phase === "attract") {
      const buf = attractSnakeRef.current;
      const step = attractStepRef.current;
      const len = ATTRACT_PATH.length;
      for (let i = 0; i < buf.length; i++) {
        buf[i] = ATTRACT_PATH[(step - i + len) % len];
      }
      renderSnake = buf;
    } else {
      renderSnake = snakeRef.current;
    }

    const renderFood: Cell =
      phase === "attract"
        ? ATTRACT_PATH[(attractStepRef.current + 9) % ATTRACT_PATH.length]
        : foodRef.current;

    // Pulsing neon food apple (fast translucent halo replaces slow CPU shadowBlur).
    const pulse = 0.34 + Math.sin(t * 7.5) * 0.07;
    const foodCx = PAD_X + renderFood.x * CELL + CELL / 2;
    const foodCy = PAD_Y + renderFood.y * CELL + CELL / 2;
    ctx.fillStyle = "rgba(255, 77, 109, 0.28)";
    ctx.beginPath();
    ctx.arc(foodCx, foodCy, CELL * (pulse + 0.24), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ff4d6d";
    ctx.beginPath();
    ctx.arc(foodCx, foodCy, CELL * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffc2cd";
    ctx.beginPath();
    ctx.arc(foodCx - 2.5, foodCy - 2.5, CELL * 0.12, 0, Math.PI * 2);
    ctx.fill();

    // Snake segments
    for (let i = renderSnake.length - 1; i >= 0; i--) {
      const seg = renderSnake[i];
      const isHead = i === 0;
      const sx = PAD_X + seg.x * CELL + 2;
      const sy = PAD_Y + seg.y * CELL + 2;
      const sw = CELL - 4;
      const sh = CELL - 4;

      if (isHead) {
        ctx.globalAlpha = 0.24;
        ctx.fillStyle = accent;
        ctx.fillRect(sx - 3, sy - 3, sw + 6, sh + 6);
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#c4ffea";
        ctx.fillRect(sx, sy, sw, sh);
      } else {
        ctx.globalAlpha = Math.max(0.45, 1 - i * 0.025);
        ctx.fillStyle = i % 2 === 0 ? accent : primary;
        ctx.fillRect(sx, sy, sw, sh);
      }

      // Tiny directional eyes on the head
      if (isHead) {
        let moveDir: Direction = dirRef.current;
        if (phase === "attract") {
          const neck = renderSnake[1];
          if (!neck) moveDir = "right";
          else if (seg.x > neck.x) moveDir = "right";
          else if (seg.x < neck.x) moveDir = "left";
          else if (seg.y > neck.y) moveDir = "down";
          else moveDir = "up";
        }

        ctx.globalAlpha = 1;
        ctx.fillStyle = "#03100b";
        const eyeSize = 3;
        if (moveDir === "right") {
          ctx.fillRect(sx + sw - 5, sy + 3, eyeSize, eyeSize);
          ctx.fillRect(sx + sw - 5, sy + sh - 6, eyeSize, eyeSize);
        } else if (moveDir === "left") {
          ctx.fillRect(sx + 2, sy + 3, eyeSize, eyeSize);
          ctx.fillRect(sx + 2, sy + sh - 6, eyeSize, eyeSize);
        } else if (moveDir === "up") {
          ctx.fillRect(sx + 3, sy + 2, eyeSize, eyeSize);
          ctx.fillRect(sx + sw - 6, sy + 2, eyeSize, eyeSize);
        } else {
          ctx.fillRect(sx + 3, sy + sh - 5, eyeSize, eyeSize);
          ctx.fillRect(sx + sw - 6, sy + sh - 5, eyeSize, eyeSize);
        }
      }
    }
    ctx.globalAlpha = 1;

    // Eat spark particles
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    // In-CRT overlays for Ready / Paused / Game Over
    if (phase === "ready" || phase === "paused" || phase === "gameover") {
      ctx.fillStyle = "rgba(3, 10, 8, 0.72)";
      ctx.fillRect(PAD_X, PAD_Y, boardW, boardH);

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const centerX = CANVAS_W / 2;
      const centerY = PAD_Y + boardH / 2;

      if (phase === "ready") {
        ctx.save();
        ctx.shadowColor = accent;
        ctx.shadowBlur = 18;
        ctx.fillStyle = "#eafff7";
        ctx.font = '700 38px "JetBrains Mono", monospace';
        ctx.fillText("SNAKE", centerX, centerY - 36);
        ctx.restore();

        ctx.fillStyle = accent;
        ctx.font = '600 15px "JetBrains Mono", monospace';
        ctx.fillText("ARROWS / WASD TO MOVE", centerX, centerY + 8);

        if (Math.floor(t * 2.4) % 2 === 0) {
          ctx.fillStyle = "#ffcc66";
          ctx.font = '700 16px "JetBrains Mono", monospace';
          ctx.fillText("PRESS SPACE OR CLICK TO START", centerX, centerY + 44);
        }
      } else if (phase === "paused") {
        ctx.fillStyle = "#eafff7";
        ctx.font = '700 32px "JetBrains Mono", monospace';
        ctx.fillText("PAUSED", centerX, centerY - 14);
        ctx.fillStyle = accent;
        ctx.font = '600 15px "JetBrains Mono", monospace';
        ctx.fillText("PRESS P OR SPACE TO RESUME", centerX, centerY + 26);
      } else {
        ctx.save();
        ctx.shadowColor = "#ff4d6d";
        ctx.shadowBlur = 16;
        ctx.fillStyle = newBestRef.current ? "#ffcc66" : "#ff6b81";
        ctx.font = '700 34px "JetBrains Mono", monospace';
        ctx.fillText(
          newBestRef.current ? "NEW HIGH SCORE!" : "GAME OVER",
          centerX,
          centerY - 40,
        );
        ctx.restore();

        ctx.fillStyle = "#eafff7";
        ctx.font = '700 18px "JetBrains Mono", monospace';
        ctx.fillText(
          `SCORE ${scoreRef.current}   ·   BEST ${displayBest}`,
          centerX,
          centerY + 4,
        );

        if (Math.floor(t * 2.4) % 2 === 0) {
          ctx.fillStyle = accent;
          ctx.font = '700 15px "JetBrains Mono", monospace';
          ctx.fillText("SPACE / CLICK TO PLAY AGAIN", centerX, centerY + 44);
        }
      }
    }

    // Bottom status bar
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '700 13px "JetBrains Mono", monospace';
    if (phase === "attract") {
      if (Math.floor(t * 2.2) % 2 === 0) {
        ctx.fillStyle = "#d6deeb";
        ctx.fillText("CLICK CABINET TO PLAY ./SNAKE", CANVAS_W / 2, CANVAS_H - 16);
      }
    } else if (phase === "playing") {
      ctx.fillStyle = "#7c9b90";
      ctx.fillText("WASD / ARROWS  ·  P PAUSE  ·  ESC EXIT", CANVAS_W / 2, CANVAS_H - 16);
    } else {
      ctx.fillStyle = "#7c9b90";
      ctx.fillText("ESC TO STEP BACK TO ROOM", CANVAS_W / 2, CANVAS_H - 16);
    }

    // Blit pre-rendered CRT scanlines + radial screen vignette in one call.
    ctx.drawImage(overlayCanvas, 0, 0);

    texture.needsUpdate = true;
  });

  return (
    <mesh position={[0, 6.25, 1.56]} rotation={[-0.24, 0, 0]}>
      <planeGeometry args={[3.95, 2.95]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}

function ArcadeCabinet({
  theme = "emerald",
  active = false,
  onActivate,
  onExit,
  onHudUpdate,
  controlSignal = null,
}: {
  theme?: StudioThemeId;
  active?: boolean;
  onActivate?: () => void;
  onExit?: () => void;
  onHudUpdate?: (state: ArcadeHudState) => void;
  controlSignal?: { action: ArcadeControlAction; nonce: number } | null;
}) {
  const palette = STUDIO_THEMES[theme];
  const { scene } = useGLTF(MODEL_URL);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const hoveredRef = useRef(false);
  const lightRef = useRef<THREE.PointLight | null>(null);
  const clickTriggerRef = useRef<(() => void) | null>(null);

  const { model, clonedMaterials } = useMemo(() => {
    const clone = scene.clone(true);
    const mats: THREE.Material[] = [];
    clone.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const tintMaterial = (mat: THREE.Material) => {
        const next = mat.clone();
        if (next instanceof THREE.MeshStandardMaterial) {
          next.color.multiply(new THREE.Color("#b4c4be"));
          next.roughness = Math.max(0.45, next.roughness);
        }
        mats.push(next);
        return next;
      };
      child.material = Array.isArray(child.material)
        ? child.material.map(tintMaterial)
        : tintMaterial(child.material);
    });
    return { model: clone, clonedMaterials: mats };
  }, [scene]);

  useEffect(() => {
    return () => {
      clonedMaterials.forEach((mat) => mat.dispose());
    };
  }, [clonedMaterials]);

  const marqueeTex = useMemo(
    () => createMarqueeTexture(palette.bright),
    [palette.bright],
  );

  useEffect(() => () => marqueeTex.dispose(), [marqueeTex]);

  useEffect(() => {
    return () => {
      if (hoveredRef.current) {
        hoveredRef.current = false;
        popPointerCursor();
      }
    };
  }, []);

  return (
    <group
      position={ARCADE_CABINET_POS}
      rotation={ARCADE_CABINET_ROT}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        if (!hoveredRef.current) {
          hoveredRef.current = true;
          pushPointerCursor();
        }
      }}
      onPointerOut={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        if (hoveredRef.current) {
          hoveredRef.current = false;
          popPointerCursor();
        }
      }}
      onPointerDown={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        pointerStart.current = {
          x: e.nativeEvent.clientX,
          y: e.nativeEvent.clientY,
        };
      }}
      onPointerUp={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        const start = pointerStart.current;
        pointerStart.current = null;
        if (!start) return;
        if (
          Math.hypot(
            e.nativeEvent.clientX - start.x,
            e.nativeEvent.clientY - start.y,
          ) < 6
        ) {
          if (active) {
            clickTriggerRef.current?.();
          } else {
            playKeyClick(0.3);
            onActivate?.();
          }
        }
      }}
    >
      <primitive object={model} scale={CABINET_SCALE} />

      {/* Grounded matte plinth so the cabinet anchors cleanly onto the studio mat */}
      <mesh position={[0, 0.08, 0.35]}>
        <boxGeometry args={[6.4, 0.16, 8.2]} />
        <meshLambertMaterial color="#0a120f" />
      </mesh>
      <mesh position={[0, 0.17, 4.42]}>
        <boxGeometry args={[6.2, 0.04, 0.08]} />
        <meshBasicMaterial
          color={active ? palette.bright : palette.primary}
          transparent
          opacity={active ? 0.85 : 0.4}
          toneMapped={false}
        />
      </mesh>

      {/* Recessed dark CRT bezel backing + subtle emissive frame */}
      <mesh position={[0, 6.25, 1.47]} rotation={[-0.24, 0, 0]}>
        <planeGeometry args={[4.3, 3.3]} />
        <meshBasicMaterial color="#030706" />
      </mesh>
      <mesh position={[0, 6.25, 1.51]} rotation={[-0.24, 0, 0]}>
        <planeGeometry args={[4.08, 3.08]} />
        <meshBasicMaterial
          color={palette.primary}
          transparent
          opacity={active ? 0.42 : 0.18}
          toneMapped={false}
        />
      </mesh>

      <SnakeCrtScreen
        accent={palette.bright}
        primary={palette.primary}
        active={active}
        onExit={onExit}
        onHudUpdate={onHudUpdate}
        controlSignal={controlSignal}
        lightRef={lightRef}
        clickTriggerRef={clickTriggerRef}
      />

      {/* Glowing top neon marquee */}
      <mesh position={[0, 9.65, 2.32]} rotation={[-0.08, 0, 0]}>
        <planeGeometry args={[4.4, 1.05]} />
        <meshBasicMaterial map={marqueeTex} toneMapped={false} />
      </mesh>

      {/* Dynamic CRT glow only when actively focused on the arcade cabinet so
          idle room views avoid an extra scene-wide point light per fragment. */}
      {active && (
        <pointLight
          ref={lightRef}
          position={[0, 6.2, 3.8]}
          color={palette.bright}
          intensity={14}
          distance={18}
          decay={2}
        />
      )}
    </group>
  );
}

export default memo(ArcadeCabinet);

useGLTF.preload(MODEL_URL);
