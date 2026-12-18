"use client";

import { useEffect, useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import {
  emitCameraView,
  emitOpenGame,
  playKeyClick,
  popPointerCursor,
  pushPointerCursor,
  STUDIO_THEMES,
  type StudioThemeId,
} from "./laptopInput";

const MODEL_URL = "/models/sourced/ArcadeMachine/arcade-machine.glb";
const CABINET_POS: [number, number, number] = [-20.5, 0, -14.5];
const CABINET_ROT: [number, number, number] = [0, 0.58, 0];
const CABINET_SCALE = 14.5;

// Autonomous attract-mode Snake loop drawn at 10fps onto the arcade CRT.
const GRID_W = 18;
const GRID_H = 12;

type Cell = { x: number; y: number };

const ATTRACT_PATH: Cell[] = [
  { x: 3, y: 6 },
  { x: 4, y: 6 },
  { x: 5, y: 6 },
  { x: 6, y: 6 },
  { x: 7, y: 6 },
  { x: 8, y: 6 },
  { x: 9, y: 6 },
  { x: 10, y: 6 },
  { x: 11, y: 6 },
  { x: 12, y: 6 },
  { x: 13, y: 6 },
  { x: 14, y: 6 },
  { x: 14, y: 5 },
  { x: 14, y: 4 },
  { x: 14, y: 3 },
  { x: 13, y: 3 },
  { x: 12, y: 3 },
  { x: 11, y: 3 },
  { x: 10, y: 3 },
  { x: 9, y: 3 },
  { x: 8, y: 3 },
  { x: 7, y: 3 },
  { x: 6, y: 3 },
  { x: 5, y: 3 },
  { x: 4, y: 3 },
  { x: 3, y: 3 },
  { x: 3, y: 4 },
  { x: 3, y: 5 },
];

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

function SnakeAttractScreen({ accent }: { accent: string }) {
  const lastDrawRef = useRef(-1);
  const stepRef = useRef(0);

  const { ctx, texture } = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 192;
    const context = canvas.getContext("2d");
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    return { ctx: context, texture: tex };
  }, []);

  useEffect(() => () => texture.dispose(), [texture]);

  useFrame(({ clock }) => {
    if (!ctx) return;
    const t = clock.elapsedTime;
    if (t - lastDrawRef.current < 1 / 10) return;
    lastDrawRef.current = t;
    stepRef.current = (stepRef.current + 1) % ATTRACT_PATH.length;

    const padX = 14;
    const padY = 26;
    const cellW = Math.floor((256 - padX * 2) / GRID_W);
    const cellH = Math.floor((192 - padY - 26) / GRID_H);

    // Dark CRT screen
    ctx.fillStyle = "#040b08";
    ctx.fillRect(0, 0, 256, 192);

    // Faint pixel grid
    ctx.strokeStyle = "rgba(67, 217, 173, 0.08)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= GRID_W; x++) {
      ctx.beginPath();
      ctx.moveTo(padX + x * cellW, padY);
      ctx.lineTo(padX + x * cellW, padY + GRID_H * cellH);
      ctx.stroke();
    }
    for (let y = 0; y <= GRID_H; y++) {
      ctx.beginPath();
      ctx.moveTo(padX, padY + y * cellH);
      ctx.lineTo(padX + GRID_W * cellW, padY + y * cellH);
      ctx.stroke();
    }

    // Header
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = "left";
    ctx.fillStyle = accent;
    ctx.fillText("1UP  00420", padX, 16);
    ctx.textAlign = "right";
    ctx.fillStyle = "#ffcc66";
    ctx.fillText("HI  01337", 256 - padX, 16);

    // Pulsing food apple
    const food = ATTRACT_PATH[(stepRef.current + 8) % ATTRACT_PATH.length];
    const pulse = 0.34 + Math.sin(t * 7) * 0.08;
    ctx.fillStyle = "#ff4d6d";
    ctx.beginPath();
    ctx.arc(
      padX + food.x * cellW + cellW / 2,
      padY + food.y * cellH + cellH / 2,
      Math.min(cellW, cellH) * pulse,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    // Snake body
    const len = 8;
    for (let i = len - 1; i >= 0; i--) {
      const seg =
        ATTRACT_PATH[(stepRef.current - i + ATTRACT_PATH.length) % ATTRACT_PATH.length];
      ctx.fillStyle = i === 0 ? "#a7ffdf" : i % 2 === 0 ? accent : "#2bbc8a";
      ctx.fillRect(
        padX + seg.x * cellW + 1,
        padY + seg.y * cellH + 1,
        cellW - 2,
        cellH - 2,
      );
    }

    // Blinking insert-coin prompt
    if (Math.floor(t * 2.2) % 2 === 0) {
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillStyle = "#d6deeb";
      ctx.fillText("CLICK TO PLAY ./SNAKE", 128, 178);
    }

    // Subtle scanlines
    ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
    for (let y = 0; y < 192; y += 3) {
      ctx.fillRect(0, y, 256, 1);
    }

    texture.needsUpdate = true;
  });

  return (
    <mesh position={[0, 6.25, 1.56]} rotation={[-0.24, 0, 0]}>
      <planeGeometry args={[3.95, 2.95]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}

export default function ArcadeCabinet({
  theme = "emerald",
}: {
  theme?: StudioThemeId;
}) {
  const palette = STUDIO_THEMES[theme];
  const { scene } = useGLTF(MODEL_URL);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const hoveredRef = useRef(false);

  const model = useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;
      const tintMaterial = (mat: THREE.Material) => {
        const next = mat.clone();
        if (next instanceof THREE.MeshStandardMaterial) {
          // Slightly cool-darken the bright Kenney palette so it fits the dark
          // studio aesthetic while keeping crisp retro cabinet contrast.
          next.color.multiply(new THREE.Color("#b4c4be"));
          next.roughness = Math.max(0.45, next.roughness);
        }
        return next;
      };
      child.material = Array.isArray(child.material)
        ? child.material.map(tintMaterial)
        : tintMaterial(child.material);
    });
    return clone;
  }, [scene]);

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
      position={CABINET_POS}
      rotation={CABINET_ROT}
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
          playKeyClick(0.3);
          emitCameraView("arcade");
          setTimeout(() => emitOpenGame("snake"), 420);
        }
      }}
    >
      <primitive object={model} scale={CABINET_SCALE} />

      {/* Recessed dark CRT bezel backing */}
      <mesh position={[0, 6.25, 1.48]} rotation={[-0.24, 0, 0]}>
        <planeGeometry args={[4.25, 3.25]} />
        <meshBasicMaterial color="#030706" />
      </mesh>
      <SnakeAttractScreen accent={palette.bright} />

      {/* Glowing top neon marquee */}
      <mesh position={[0, 9.65, 2.32]} rotation={[-0.08, 0, 0]}>
        <planeGeometry args={[4.4, 1.05]} />
        <meshBasicMaterial map={marqueeTex} toneMapped={false} />
      </mesh>

      {/* Subtle CRT glow onto the surrounding floor & cabinet */}
      <pointLight
        position={[0, 6.2, 3.8]}
        color={palette.bright}
        intensity={12}
        distance={16}
        decay={2}
      />
    </group>
  );
}

useGLTF.preload(MODEL_URL);
