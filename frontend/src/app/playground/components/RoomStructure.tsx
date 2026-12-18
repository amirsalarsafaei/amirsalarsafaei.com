"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";

const ROOM_WIDTH = 140;
const ROOM_DEPTH = 140;
const ROOM_HEIGHT = 42;
const WALL_THICKNESS = 0.5;
const BASEBOARD_HEIGHT = 1.1;

function createSurfaceTexture(baseHex: string, grainDelta: number, repeat: number) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural panel grid + fine surface grain so large walls and
  // floor planes catch light naturally instead of reading as untextured slabs.
  ctx.strokeStyle = "rgba(67, 217, 173, 0.03)";
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, size - 1, size - 1);

  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < data.length; i += 4) {
    const n = (nextRand() - 0.5) * grainDelta;
    data[i] = Math.max(0, Math.min(255, data[i] + n));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + n));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default function RoomStructure() {
  const halfW = ROOM_WIDTH / 2;
  const halfD = ROOM_DEPTH / 2;

  const { wallMap, floorMap } = useMemo(() => {
    return {
      wallMap: createSurfaceTexture("#1b2723", 10, 10),
      floorMap: createSurfaceTexture("#111a16", 8, 16),
    };
  }, []);

  useEffect(() => {
    return () => {
      wallMap?.dispose();
      floorMap?.dispose();
    };
  }, [wallMap, floorMap]);

  return (
    <group>
      {/* Back wall */}
      <mesh
        position={[0, ROOM_HEIGHT / 2, -halfD - WALL_THICKNESS / 2]}
        receiveShadow
      >
        <boxGeometry args={[ROOM_WIDTH, ROOM_HEIGHT, WALL_THICKNESS]} />
        <meshStandardMaterial
          map={wallMap ?? undefined}
          color="#1d2b26"
          emissive="#091310"
          emissiveIntensity={0.35}
          metalness={0.05}
          roughness={0.94}
        />
      </mesh>

      {/* Front wall */}
      <mesh
        position={[0, ROOM_HEIGHT / 2, halfD + WALL_THICKNESS / 2]}
        receiveShadow
      >
        <boxGeometry args={[ROOM_WIDTH, ROOM_HEIGHT, WALL_THICKNESS]} />
        <meshStandardMaterial
          map={wallMap ?? undefined}
          color="#1d2b26"
          emissive="#091310"
          emissiveIntensity={0.35}
          metalness={0.05}
          roughness={0.94}
        />
      </mesh>

      {/* Left wall */}
      <mesh
        position={[-halfW - WALL_THICKNESS / 2, ROOM_HEIGHT / 2, 0]}
        receiveShadow
      >
        <boxGeometry args={[WALL_THICKNESS, ROOM_HEIGHT, ROOM_DEPTH]} />
        <meshStandardMaterial
          map={wallMap ?? undefined}
          color="#1d2b26"
          emissive="#091310"
          emissiveIntensity={0.35}
          metalness={0.05}
          roughness={0.94}
        />
      </mesh>

      {/* Right wall */}
      <mesh
        position={[halfW + WALL_THICKNESS / 2, ROOM_HEIGHT / 2, 0]}
        receiveShadow
      >
        <boxGeometry args={[WALL_THICKNESS, ROOM_HEIGHT, ROOM_DEPTH]} />
        <meshStandardMaterial
          map={wallMap ?? undefined}
          color="#1d2b26"
          emissive="#091310"
          emissiveIntensity={0.35}
          metalness={0.05}
          roughness={0.94}
        />
      </mesh>

      {/* Perimeter baseboards + subtle emerald shadow-gap trim */}
      <group>
        <mesh position={[0, BASEBOARD_HEIGHT / 2, -halfD + 0.15]}>
          <boxGeometry args={[ROOM_WIDTH, BASEBOARD_HEIGHT, 0.3]} />
          <meshStandardMaterial color="#0b1210" roughness={0.85} metalness={0.2} />
        </mesh>
        <mesh position={[0, BASEBOARD_HEIGHT + 0.08, -halfD + 0.18]}>
          <boxGeometry args={[ROOM_WIDTH - 4, 0.12, 0.08]} />
          <meshBasicMaterial color="#2bbc8a" transparent opacity={0.28} />
        </mesh>

        <mesh position={[-halfW + 0.15, BASEBOARD_HEIGHT / 2, 0]}>
          <boxGeometry args={[0.3, BASEBOARD_HEIGHT, ROOM_DEPTH]} />
          <meshStandardMaterial color="#0b1210" roughness={0.85} metalness={0.2} />
        </mesh>
        <mesh position={[halfW - 0.15, BASEBOARD_HEIGHT / 2, 0]}>
          <boxGeometry args={[0.3, BASEBOARD_HEIGHT, ROOM_DEPTH]} />
          <meshStandardMaterial color="#0b1210" roughness={0.85} metalness={0.2} />
        </mesh>
      </group>

      {/* Overhead studio light fixtures grounding the ceiling wash */}
      {[-18, 18].map((x) => (
        <group key={x} position={[x, ROOM_HEIGHT - 0.45, -8]}>
          <mesh>
            <boxGeometry args={[14, 0.35, 1.4]} />
            <meshStandardMaterial color="#101815" metalness={0.5} roughness={0.45} />
          </mesh>
          <mesh position={[0, -0.2, 0]}>
            <boxGeometry args={[13.2, 0.08, 0.85]} />
            <meshBasicMaterial color="#c9efe2" transparent opacity={0.72} />
          </mesh>
        </group>
      ))}

      {/* Floor */}
      <mesh
        position={[0, -0.05, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[ROOM_WIDTH, ROOM_DEPTH]} />
        <meshStandardMaterial
          map={floorMap ?? undefined}
          color="#111a16"
          emissive="#050a08"
          emissiveIntensity={0.35}
          metalness={0.14}
          roughness={0.84}
        />
      </mesh>

      {/* Ceiling */}
      <mesh position={[0, ROOM_HEIGHT, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[ROOM_WIDTH, ROOM_DEPTH]} />
        <meshStandardMaterial
          color="#141e1a"
          emissive="#060b09"
          emissiveIntensity={0.4}
          metalness={0.1}
          roughness={0.95}
        />
      </mesh>
    </group>
  );
}
