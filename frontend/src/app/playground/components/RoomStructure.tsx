"use client";

import { memo, useEffect, useMemo } from "react";
import * as THREE from "three";

const ROOM_WIDTH = 140;
const ROOM_DEPTH = 140;
const ROOM_HEIGHT = 42;
const WALL_THICKNESS = 0.5;
const BASEBOARD_HEIGHT = 1.1;

function createSurfaceTexture(
  baseHex: string,
  grainDelta: number,
  repeat: number,
) {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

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

function RoomStructure() {
  const halfW = ROOM_WIDTH / 2;
  const halfD = ROOM_DEPTH / 2;

  // Large architectural planes cover most screen pixels; Lambert avoids per-pixel
  // GGX + PMREM IBL shading on matte surfaces with near-identical appearance.
  const resources = useMemo(() => {
    const wallMap = createSurfaceTexture("#1b2723", 10, 10);
    const floorMap = createSurfaceTexture("#111a16", 8, 16);

    const wallMat = new THREE.MeshLambertMaterial({
      map: wallMap ?? undefined,
      color: "#22322c",
      emissive: "#0a1512",
      emissiveIntensity: 0.42,
    });
    const floorMat = new THREE.MeshLambertMaterial({
      map: floorMap ?? undefined,
      color: "#15211c",
      emissive: "#060c0a",
      emissiveIntensity: 0.4,
    });
    const ceilingMat = new THREE.MeshLambertMaterial({
      color: "#17231e",
      emissive: "#070d0b",
      emissiveIntensity: 0.45,
    });
    const baseboardMat = new THREE.MeshLambertMaterial({
      color: "#0b1210",
    });
    const trimMat = new THREE.MeshBasicMaterial({
      color: "#2bbc8a",
      transparent: true,
      opacity: 0.28,
    });
    const fixtureHousingMat = new THREE.MeshLambertMaterial({
      color: "#121b18",
    });
    const fixtureGlowMat = new THREE.MeshBasicMaterial({
      color: "#c9efe2",
      transparent: true,
      opacity: 0.72,
    });

    return {
      wallMap,
      floorMap,
      wallMat,
      floorMat,
      ceilingMat,
      baseboardMat,
      trimMat,
      fixtureHousingMat,
      fixtureGlowMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      resources.wallMap?.dispose();
      resources.floorMap?.dispose();
      resources.wallMat.dispose();
      resources.floorMat.dispose();
      resources.ceilingMat.dispose();
      resources.baseboardMat.dispose();
      resources.trimMat.dispose();
      resources.fixtureHousingMat.dispose();
      resources.fixtureGlowMat.dispose();
    };
  }, [resources]);

  return (
    <group>
      {/* Back wall */}
      <mesh
        position={[0, ROOM_HEIGHT / 2, -halfD - WALL_THICKNESS / 2]}
        material={resources.wallMat}
      >
        <boxGeometry args={[ROOM_WIDTH, ROOM_HEIGHT, WALL_THICKNESS]} />
      </mesh>

      {/* Front wall */}
      <mesh
        position={[0, ROOM_HEIGHT / 2, halfD + WALL_THICKNESS / 2]}
        material={resources.wallMat}
      >
        <boxGeometry args={[ROOM_WIDTH, ROOM_HEIGHT, WALL_THICKNESS]} />
      </mesh>

      {/* Left wall */}
      <mesh
        position={[-halfW - WALL_THICKNESS / 2, ROOM_HEIGHT / 2, 0]}
        material={resources.wallMat}
      >
        <boxGeometry args={[WALL_THICKNESS, ROOM_HEIGHT, ROOM_DEPTH]} />
      </mesh>

      {/* Right wall */}
      <mesh
        position={[halfW + WALL_THICKNESS / 2, ROOM_HEIGHT / 2, 0]}
        material={resources.wallMat}
      >
        <boxGeometry args={[WALL_THICKNESS, ROOM_HEIGHT, ROOM_DEPTH]} />
      </mesh>

      {/* Perimeter baseboards + subtle emerald shadow-gap trim */}
      <group>
        <mesh
          position={[0, BASEBOARD_HEIGHT / 2, -halfD + 0.15]}
          material={resources.baseboardMat}
        >
          <boxGeometry args={[ROOM_WIDTH, BASEBOARD_HEIGHT, 0.3]} />
        </mesh>
        <mesh
          position={[0, BASEBOARD_HEIGHT + 0.08, -halfD + 0.18]}
          material={resources.trimMat}
        >
          <boxGeometry args={[ROOM_WIDTH - 4, 0.12, 0.08]} />
        </mesh>

        <mesh
          position={[-halfW + 0.15, BASEBOARD_HEIGHT / 2, 0]}
          material={resources.baseboardMat}
        >
          <boxGeometry args={[0.3, BASEBOARD_HEIGHT, ROOM_DEPTH]} />
        </mesh>
        <mesh
          position={[halfW - 0.15, BASEBOARD_HEIGHT / 2, 0]}
          material={resources.baseboardMat}
        >
          <boxGeometry args={[0.3, BASEBOARD_HEIGHT, ROOM_DEPTH]} />
        </mesh>
      </group>

      {/* Overhead studio light fixtures grounding the ceiling wash */}
      {[-18, 18].map((x) => (
        <group key={x} position={[x, ROOM_HEIGHT - 0.45, -8]}>
          <mesh material={resources.fixtureHousingMat}>
            <boxGeometry args={[14, 0.35, 1.4]} />
          </mesh>
          <mesh position={[0, -0.2, 0]} material={resources.fixtureGlowMat}>
            <boxGeometry args={[13.2, 0.08, 0.85]} />
          </mesh>
        </group>
      ))}

      {/* Floor */}
      <mesh
        position={[0, -0.05, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={resources.floorMat}
      >
        <planeGeometry args={[ROOM_WIDTH, ROOM_DEPTH]} />
      </mesh>

      {/* Ceiling */}
      <mesh
        position={[0, ROOM_HEIGHT, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        material={resources.ceilingMat}
      >
        <planeGeometry args={[ROOM_WIDTH, ROOM_DEPTH]} />
      </mesh>
    </group>
  );
}

export default memo(RoomStructure);
