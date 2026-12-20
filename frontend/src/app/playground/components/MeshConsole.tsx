"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { RoundedBox, Text } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import {
  emitCameraView,
  emitMeshChaos,
  onMeshChaos,
  playKeyClick,
  popPointerCursor,
  pushPointerCursor,
  STUDIO_THEMES,
  type StudioThemeId,
} from "./laptopInput";

const CONSOLE_POS: [number, number, number] = [15.4, 0, -1.2];
const CONSOLE_ROT: [number, number, number] = [0, -0.44, 0];
const FONT_MONO = "/fonts/JetBrainsMono-Bold.ttf";
const CHAOS_DURATION_SEC = 7.5;

type NodeSpec = {
  id: string;
  label: string;
  pos: [number, number, number];
  kind: "core" | "gateway" | "policy" | "failover" | "db";
  radius: number;
};

const MESH_NODES: NodeSpec[] = [
  { id: "envoy", label: "ENVOY", pos: [0, 5.45, 1.45], kind: "gateway", radius: 0.34 },
  { id: "opa", label: "OPA <5ms", pos: [-1.55, 4.7, 0.35], kind: "policy", radius: 0.3 },
  { id: "auth", label: "AUTH-0", pos: [0, 4.35, -0.1], kind: "core", radius: 0.44 },
  { id: "grpc", label: "gRPC", pos: [1.55, 4.65, 0.3], kind: "gateway", radius: 0.3 },
  { id: "failover", label: "FAILOVER", pos: [-1.3, 3.2, -1.2], kind: "failover", radius: 0.28 },
  { id: "pg", label: "PG-16", pos: [1.15, 3.25, -1.25], kind: "db", radius: 0.33 },
];

type EdgeSpec = {
  from: number;
  to: number;
  mode: "primary" | "failover" | "always";
};

const MESH_EDGES: EdgeSpec[] = [
  { from: 0, to: 1, mode: "always" },
  { from: 0, to: 3, mode: "always" },
  { from: 1, to: 2, mode: "primary" },
  { from: 2, to: 3, mode: "primary" },
  { from: 2, to: 5, mode: "primary" },
  { from: 3, to: 5, mode: "always" },
  { from: 1, to: 4, mode: "failover" },
  { from: 4, to: 5, mode: "failover" },
  { from: 4, to: 3, mode: "failover" },
];

type PacketSeed = {
  edgeIdx: number;
  speed: number;
  offset: number;
  reverse: boolean;
};

const PACKETS: PacketSeed[] = [
  { edgeIdx: 0, speed: 0.65, offset: 0.0, reverse: false },
  { edgeIdx: 1, speed: 0.58, offset: 0.35, reverse: false },
  { edgeIdx: 2, speed: 0.72, offset: 0.15, reverse: false },
  { edgeIdx: 2, speed: 0.6, offset: 0.65, reverse: false },
  { edgeIdx: 3, speed: 0.68, offset: 0.25, reverse: false },
  { edgeIdx: 4, speed: 0.52, offset: 0.5, reverse: false },
  { edgeIdx: 4, speed: 0.56, offset: 0.1, reverse: true },
  { edgeIdx: 5, speed: 0.62, offset: 0.7, reverse: false },
  { edgeIdx: 6, speed: 0.85, offset: 0.0, reverse: false },
  { edgeIdx: 6, speed: 0.8, offset: 0.5, reverse: false },
  { edgeIdx: 7, speed: 0.78, offset: 0.25, reverse: false },
  { edgeIdx: 7, speed: 0.74, offset: 0.75, reverse: false },
  { edgeIdx: 8, speed: 0.82, offset: 0.4, reverse: false },
];

const UP_VEC = new THREE.Vector3(0, 1, 0);

function EdgeBeam({
  from,
  to,
  mode,
  chaosRef,
  themePrimary,
  themeSecondary,
}: {
  from: [number, number, number];
  to: [number, number, number];
  mode: EdgeSpec["mode"];
  chaosRef: React.RefObject<number>;
  themePrimary: string;
  themeSecondary: string;
}) {
  const matRef = useRef<THREE.MeshBasicMaterial>(null);

  const { position, quaternion, length } = useMemo(() => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const dir = b.clone().sub(a);
    const len = dir.length();
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(
      UP_VEC,
      dir.clone().normalize(),
    );
    return {
      position: [mid.x, mid.y, mid.z] as [number, number, number],
      quaternion: quat,
      length: len,
    };
  }, [from, to]);

  const colorHealthy = useMemo(
    () => new THREE.Color(mode === "always" ? themeSecondary : themePrimary),
    [mode, themePrimary, themeSecondary],
  );
  const colorAmber = useMemo(() => new THREE.Color("#ffcc66"), []);
  const colorDead = useMemo(() => new THREE.Color("#ff5f57"), []);

  useFrame(() => {
    const mat = matRef.current;
    if (!mat) return;
    const chaos = chaosRef.current > 0;
    if (mode === "primary") {
      mat.color.copy(chaos ? colorDead : colorHealthy);
      mat.opacity = chaos ? 0.14 : 0.42;
    } else if (mode === "failover") {
      mat.color.copy(chaos ? colorAmber : colorHealthy);
      mat.opacity = chaos ? 0.72 : 0.1;
    } else {
      mat.color.copy(colorHealthy);
      mat.opacity = 0.34;
    }
  });

  return (
    <mesh position={position} quaternion={quaternion}>
      <cylinderGeometry args={[0.018, 0.018, length, 6]} />
      <meshBasicMaterial
        ref={matRef}
        color={themePrimary}
        transparent
        opacity={0.35}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

function TelemetryDisplay({
  chaosRef,
  theme,
}: {
  chaosRef: React.RefObject<number>;
  theme: StudioThemeId;
}) {
  const palette = STUDIO_THEMES[theme];
  const historyRef = useRef<number[]>(Array.from({ length: 34 }, () => 4.2));
  const lastDrawRef = useRef(-1);

  const { ctx, texture } = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 160;
    const context = canvas.getContext("2d");
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return { ctx: context, texture: tex };
  }, []);

  useEffect(() => () => texture.dispose(), [texture]);

  useFrame(({ clock }) => {
    if (!ctx) return;
    const t = clock.elapsedTime;
    if (t - lastDrawRef.current < 1 / 10) return;
    lastDrawRef.current = t;

    const chaosLeft = chaosRef.current;
    const inChaos = chaosLeft > 0;
    const recovering = inChaos && chaosLeft < 2.2;

    const targetLat = inChaos
      ? recovering
        ? 9.5 + Math.sin(t * 7) * 1.4
        : 34 + Math.sin(t * 9.3) * 7.5
      : 3.8 + Math.sin(t * 2.3) * 0.55 + Math.cos(t * 5.1) * 0.25;

    const hist = historyRef.current;
    hist.push(targetLat);
    if (hist.length > 34) hist.shift();

    // Background
    ctx.fillStyle = "#060d0b";
    ctx.fillRect(0, 0, 320, 160);

    // Subtle grid
    ctx.strokeStyle = "rgba(94, 242, 194, 0.07)";
    ctx.lineWidth = 1;
    for (let x = 20; x < 320; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 160);
      ctx.stroke();
    }
    for (let y = 24; y < 160; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(320, y);
      ctx.stroke();
    }

    // Header
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.fillStyle = "#d6deeb";
    ctx.textBaseline = "top";
    ctx.fillText("MESH-01 · TIER-0 AUTH", 12, 10);

    // Status pill
    const badgeColor = inChaos ? (recovering ? "#ffcc66" : "#ff6b6b") : palette.bright;
    const badgeText = inChaos ? (recovering ? "HEALING" : "FAILOVER") : "HEALTHY";
    ctx.fillStyle = inChaos
      ? "rgba(255, 107, 107, 0.16)"
      : "rgba(67, 217, 173, 0.14)";
    ctx.fillRect(228, 8, 80, 18);
    ctx.strokeStyle = badgeColor;
    ctx.strokeRect(228.5, 8.5, 79, 17);
    ctx.fillStyle = badgeColor;
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.fillText(badgeText, 240, 12);

    // Metrics row
    const rps = inChaos ? 512 + Math.round(Math.sin(t * 4) * 18) : 596 + Math.round(Math.sin(t * 2) * 14);
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.fillStyle = "#7c948c";
    ctx.fillText("OPA p99.9", 12, 36);
    ctx.fillText("RPS", 118, 36);
    ctx.fillText("ROUTE", 204, 36);

    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillStyle = inChaos ? "#ffcc66" : palette.bright;
    ctx.fillText(`${targetLat.toFixed(1)}ms`, 12, 50);
    ctx.fillStyle = "#d6deeb";
    ctx.fillText(`${rps}/s`, 118, 50);
    ctx.fillStyle = inChaos ? "#ffcc66" : palette.secondary;
    ctx.fillText(inChaos ? "DEGRADED" : "mTLS-OK", 204, 50);

    // Sparkline chart box
    const gx = 12;
    const gy = 78;
    const gw = 296;
    const gh = 54;
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = "rgba(94, 242, 194, 0.2)";
    ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);

    ctx.beginPath();
    hist.forEach((val, idx) => {
      const x = gx + (idx / (hist.length - 1)) * gw;
      const norm = Math.min(1, val / 48);
      const y = gy + gh - 4 - norm * (gh - 10);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = inChaos ? "#ffcc66" : palette.bright;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Footer
    ctx.font = '500 9px "JetBrains Mono", monospace';
    ctx.fillStyle = "#6c857d";
    ctx.fillText(
      inChaos
        ? `> rerouting traffic via FAILOVER (${chaosLeft.toFixed(1)}s)`
        : "$ meshctl watch --mtls · click FAULT to test",
      12,
      141,
    );

    texture.needsUpdate = true;
  });

  return (
    <mesh position={[0, 1.38, 1.78]} rotation={[-0.38, 0, 0]}>
      <planeGeometry args={[2.95, 1.48]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}

export default function MeshConsole({
  theme = "emerald",
}: {
  theme?: StudioThemeId;
}) {
  const palette = STUDIO_THEMES[theme];
  const chaosRef = useRef(0);
  const haloGroupRef = useRef<THREE.Group>(null);
  const sweepRef = useRef<THREE.Mesh>(null);
  const nodeRefs = useRef<(THREE.Mesh | null)[]>([]);
  const nodeMatRefs = useRef<(THREE.MeshStandardMaterial | null)[]>([]);
  const packetRefs = useRef<(THREE.Mesh | null)[]>([]);
  const packetMatRefs = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const [btnHovered, setBtnHovered] = useState(false);
  const btnHoveredRef = useRef(false);
  const chassisHovered = useRef(false);

  const colorPrimary = useMemo(() => new THREE.Color(palette.primary), [palette.primary]);
  const colorBright = useMemo(() => new THREE.Color(palette.bright), [palette.bright]);
  const colorSecondary = useMemo(() => new THREE.Color(palette.secondary), [palette.secondary]);
  const colorAmber = useMemo(() => new THREE.Color("#ffcc66"), []);
  const colorRed = useMemo(() => new THREE.Color("#ff5f57"), []);

  useEffect(() => {
    return onMeshChaos(() => {
      chaosRef.current = CHAOS_DURATION_SEC;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (chassisHovered.current) {
        chassisHovered.current = false;
        popPointerCursor();
      }
      if (btnHoveredRef.current) {
        btnHoveredRef.current = false;
        popPointerCursor();
      }
    };
  }, []);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1);
    const t = clock.elapsedTime;
    if (chaosRef.current > 0) {
      chaosRef.current = Math.max(0, chaosRef.current - dt);
    }
    const inChaos = chaosRef.current > 0;

    if (haloGroupRef.current) {
      haloGroupRef.current.position.y = Math.sin(t * 1.4) * 0.12;
      haloGroupRef.current.rotation.y = Math.sin(t * 0.35) * 0.18;
    }

    if (sweepRef.current) {
      sweepRef.current.rotation.z = -t * (inChaos ? 1.8 : 0.65);
    }

    // Animate service nodes
    MESH_NODES.forEach((node, idx) => {
      const mesh = nodeRefs.current[idx];
      const mat = nodeMatRefs.current[idx];
      if (mesh) {
        mesh.rotation.y = t * (node.kind === "core" ? 0.7 : 0.45) + idx;
        mesh.rotation.x = Math.sin(t * 0.6 + idx) * 0.25;
        const pulse =
          node.kind === "core" && inChaos
            ? 1 + Math.sin(t * 14) * 0.1
            : 1 + Math.sin(t * 2.2 + idx) * 0.04;
        mesh.scale.setScalar(pulse);
      }
      if (mat) {
        if (node.kind === "core") {
          mat.emissive.copy(inChaos ? colorRed : colorBright);
          mat.emissiveIntensity = inChaos
            ? 1.4 + Math.sin(t * 12) * 0.6
            : 0.95;
        } else if (node.kind === "failover") {
          mat.emissive.copy(inChaos ? colorAmber : colorPrimary);
          mat.emissiveIntensity = inChaos ? 1.65 : 0.35;
        } else if (node.kind === "db") {
          mat.emissive.copy(colorSecondary);
          mat.emissiveIntensity = 0.85;
        } else {
          mat.emissive.copy(colorPrimary);
          mat.emissiveIntensity = 0.8;
        }
      }
    });

    // Animate gRPC request packets along active mesh edges
    PACKETS.forEach((pkt, idx) => {
      const mesh = packetRefs.current[idx];
      const mat = packetMatRefs.current[idx];
      if (!mesh || !mat) return;
      const edge = MESH_EDGES[pkt.edgeIdx];
      const active =
        edge.mode === "always" ||
        (edge.mode === "primary" && !inChaos) ||
        (edge.mode === "failover" && inChaos);

      mesh.visible = active;
      if (!active) return;

      const phase = (t * pkt.speed + pkt.offset) % 1;
      const f = pkt.reverse ? 1 - phase : phase;
      const a = MESH_NODES[edge.from].pos;
      const b = MESH_NODES[edge.to].pos;
      mesh.position.set(
        a[0] + (b[0] - a[0]) * f,
        a[1] + (b[1] - a[1]) * f,
        a[2] + (b[2] - a[2]) * f,
      );
      mat.color.copy(edge.mode === "failover" ? colorAmber : colorBright);
    });
  });

  return (
    <group
      position={CONSOLE_POS}
      rotation={CONSOLE_ROT}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        if (!chassisHovered.current) {
          chassisHovered.current = true;
          pushPointerCursor();
        }
      }}
      onPointerOut={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        if (chassisHovered.current) {
          chassisHovered.current = false;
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
          emitCameraView("mesh");
        }
      }}
    >
      {/* Grounded matte studio plinth */}
      <RoundedBox args={[4.4, 0.28, 3.6]} radius={0.08} smoothness={4} position={[0, 0.14, 0]}>
        <meshStandardMaterial color="#0b1210" roughness={0.75} metalness={0.35} />
      </RoundedBox>
      <RoundedBox args={[3.9, 1.95, 3.1]} radius={0.1} smoothness={5} position={[0, 1.24, 0]}>
        <meshStandardMaterial color="#121c18" roughness={0.62} metalness={0.28} />
      </RoundedBox>

      {/* Collar LED trim */}
      <mesh position={[0, 2.24, 0]}>
        <boxGeometry args={[3.98, 0.05, 3.18]} />
        <meshBasicMaterial color={palette.primary} transparent opacity={0.5} toneMapped={false} />
      </mesh>

      {/* Top emitter deck + glowing rings */}
      <mesh position={[0, 2.28, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.05, 1.18, 48]} />
        <meshBasicMaterial color={palette.bright} transparent opacity={0.45} toneMapped={false} />
      </mesh>
      <mesh ref={sweepRef} position={[0, 2.29, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.55, 0.62, 24, 1, 0, Math.PI * 1.35]} />
        <meshBasicMaterial color={palette.secondary} transparent opacity={0.65} toneMapped={false} />
      </mesh>

      {/* Angled telemetry screen housing + canvas */}
      <RoundedBox
        args={[3.22, 1.72, 0.16]}
        radius={0.06}
        smoothness={4}
        position={[0, 1.36, 1.68]}
        rotation={[-0.38, 0, 0]}
      >
        <meshStandardMaterial color="#09110e" roughness={0.45} metalness={0.35} />
      </RoundedBox>
      <TelemetryDisplay chaosRef={chaosRef} theme={theme} />

      {/* Tactile Chaos / Fault Injection button */}
      <group
        position={[1.38, 2.34, 1.18]}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          setBtnHovered(true);
          if (!btnHoveredRef.current) {
            btnHoveredRef.current = true;
            pushPointerCursor();
          }
        }}
        onPointerOut={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          setBtnHovered(false);
          if (btnHoveredRef.current) {
            btnHoveredRef.current = false;
            popPointerCursor();
          }
        }}
        onPointerDown={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          playKeyClick(-0.3);
          emitMeshChaos();
        }}
      >
        <RoundedBox args={[0.78, 0.16, 0.42]} radius={0.04} smoothness={4}>
          <meshStandardMaterial
            color={btnHovered ? "#ff8278" : "#d94f45"}
            emissive="#ff5f57"
            emissiveIntensity={btnHovered ? 0.9 : 0.45}
            roughness={0.38}
          />
        </RoundedBox>
        <Text
          font={FONT_MONO}
          fontSize={0.13}
          color="#0a0e0c"
          position={[0, 0.085, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          anchorX="center"
          anchorY="middle"
        >
          FAULT
        </Text>
      </group>

      {/* Floating 3D Service Mesh Topology */}
      <group ref={haloGroupRef}>
        {MESH_EDGES.map((edge, idx) => (
          <EdgeBeam
            key={idx}
            from={MESH_NODES[edge.from].pos}
            to={MESH_NODES[edge.to].pos}
            mode={edge.mode}
            chaosRef={chaosRef}
            themePrimary={palette.primary}
            themeSecondary={palette.secondary}
          />
        ))}

        {MESH_NODES.map((node, idx) => (
          <group key={node.id} position={node.pos}>
            <mesh
              ref={(el) => {
                nodeRefs.current[idx] = el;
              }}
              onPointerDown={(e: ThreeEvent<PointerEvent>) => {
                if (node.kind === "core" || node.kind === "failover") {
                  e.stopPropagation();
                  playKeyClick(0.2);
                  emitMeshChaos();
                }
              }}
            >
              {node.kind === "core" ? (
                <icosahedronGeometry args={[node.radius, 0]} />
              ) : node.kind === "db" ? (
                <cylinderGeometry args={[node.radius * 0.85, node.radius * 0.85, node.radius * 1.4, 8]} />
              ) : (
                <octahedronGeometry args={[node.radius, 0]} />
              )}
              <meshStandardMaterial
                ref={(el) => {
                  nodeMatRefs.current[idx] = el;
                }}
                color="#14231e"
                emissive={palette.primary}
                emissiveIntensity={0.85}
                roughness={0.28}
                metalness={0.5}
                toneMapped={false}
              />
            </mesh>
            <Text
              font={FONT_MONO}
              fontSize={0.21}
              color="#d6deeb"
              position={[0, node.radius + 0.36, 0]}
              anchorX="center"
              anchorY="bottom"
            >
              {node.label}
            </Text>
          </group>
        ))}

        {PACKETS.map((_, idx) => (
          <mesh
            key={`mesh-pkt-${idx}`}
            ref={(el) => {
              packetRefs.current[idx] = el;
            }}
          >
            <sphereGeometry args={[0.075, 8, 8]} />
            <meshBasicMaterial
              ref={(el) => {
                packetMatRefs.current[idx] = el;
              }}
              color={palette.bright}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>

      {/* Hologram uplight */}
      <pointLight
        position={[0, 3.8, 0.4]}
        color={palette.bright}
        intensity={9}
        distance={16}
        decay={2}
      />
    </group>
  );
}
