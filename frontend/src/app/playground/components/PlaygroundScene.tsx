"use client";

import LaptopG14Model from "@/models/LaptopG14Model";
import Tux from "@/models/Tux";
import AnimatedGopherModel from "@/models/AnimatedGopher";
import FerrisCrab from "@/models/FerrisCrab";

import { Canvas, useThree, useFrame } from "@react-three/fiber";
import {
  memo,
  Suspense,
  useRef,
  useEffect,
  useState,
  useCallback,
  useMemo,
} from "react";
import * as THREE from "three";

import Loading from "./Loading";
import "./PlaygroundScene.scss";
import Screen from "./Screen";
import MeshConsole from "./MeshConsole";
import ArcadeCabinet, {
  type ArcadeControlAction,
  type ArcadeHudState,
} from "./ArcadeCabinet";
import RoomStructure from "./RoomStructure";
import RoomProps from "./RoomProps";
import StudioEnvironment from "./StudioEnvironment";
import PlaygroundHud from "./PlaygroundHud";
import Tmux from "./Terminal/Tmux";
import { GameStatsProvider } from "../games/GameStats";
import {
  FaChevronDown,
  FaChevronLeft,
  FaChevronRight,
  FaChevronUp,
  FaGamepad,
  FaPause,
  FaPlay,
  FaTimes,
} from "react-icons/fa";
import {
  emitLaptopFocus,
  emitMeshChaos,
  emitRunCommand,
  emitStudioTheme,
  getStudioTheme,
  isExternalUiFocused,
  isLaptopTerminalFocused,
  onCameraView,
  onOpenGame,
  onStudioTheme,
  setKeySoundEnabled,
  STUDIO_THEME_ORDER,
  STUDIO_THEMES,
  type PlaygroundViewId,
  type StudioThemeId,
} from "./laptopInput";

import { OrbitControls, Grid, ContactShadows } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import CameraControlsUI from "./CameraControlsUI";

// Room bounds — must match the ROOM_* constants in RoomStructure.tsx.
const ROOM_HALF_W = 70;
const ROOM_HALF_D = 70;
const ROOM_HEIGHT = 42;
const CAM_PAD = 6;

type Vec3 = [number, number, number];

const mobilePosition: Vec3 = [0, 16, 44];
const mobileTarget: Vec3 = [0, 5.2, -4.5];
const desktopPosition: Vec3 = [0, 12.5, 26.2];
const desktopTarget: Vec3 = [0, 5.2, -4.5];

const useIsMobile = () => {
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.innerWidth <= 768,
  );

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth <= 768);
    };

    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  return isMobile;
};

const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));

function getPresetPose(
  view: PlaygroundViewId,
  isMobile: boolean,
): { position: Vec3; target: Vec3 } {
  switch (view) {
    case "screen":
      // Dead-on perpendicular to the -0.34 rad tilted laptop display.
      return isMobile
        ? { position: [0, 10.6, 7.6], target: [0, 5.72, -7.16] }
        : { position: [0, 9.45, 3.85], target: [0, 5.72, -7.16] };
    case "keyboard":
      return isMobile
        ? { position: [0, 11.5, 13.5], target: [0, 1.1, -2.0] }
        : { position: [0, 9.2, 8.2], target: [0, 1.1, -2.0] };
    case "gopher":
      return {
        position: [-3.2, 6.2, 10.6],
        target: [-11.2, 3.8, -5.2],
      };
    case "mesh":
      return {
        position: [11.2, 5.2, 7.6],
        target: [15.4, 3.3, -1.2],
      };
    case "tux":
      return {
        position: [7.2, 5.2, 2.8],
        target: [12.0, 3.4, -10.0],
      };
    case "homelab":
      return {
        position: [36.5, 9.2, -30.0],
        target: [44.5, 6.5, -51.5],
      };
    case "arcade":
      // Dead-on perpendicular to the 3D arcade CRT screen.
      return isMobile
        ? { position: [-11.28, 8.91, 5.95], target: [-16.11, 6.25, -3.8] }
        : { position: [-12.57, 8.3, 3.34], target: [-16.11, 6.35, -3.8] };
    default:
      return isMobile
        ? { position: mobilePosition, target: mobileTarget }
        : { position: desktopPosition, target: desktopTarget };
  }
}

// Browsers stop requestAnimationFrame for hidden tabs, so the first frame
// after the tab comes back carries the whole hidden duration as its delta —
// animations snap and anything doing time integration lurches. Also pauses
// WebGL while the full-screen 2D terminal covers the canvas, and steps down
// DPR if sustained frame times indicate GPU pressure.
function SceneLifecycle({
  paused,
  maxDpr,
  onDprChange,
}: {
  paused: boolean;
  maxDpr: number;
  onDprChange: (next: number) => void;
}) {
  const clock = useThree((state) => state.clock);
  const setFrameloop = useThree((state) => state.setFrameloop);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const dprRef = useRef(maxDpr);
  const slowAccumRef = useRef(0);
  const fastAccumRef = useRef(0);

  useEffect(() => {
    dprRef.current = maxDpr;
    slowAccumRef.current = 0;
    fastAccumRef.current = 0;
  }, [maxDpr]);

  useEffect(() => {
    const sync = () => {
      if (document.visibilityState === "hidden" || pausedRef.current) {
        setFrameloop("never");
      } else {
        clock.oldTime = performance.now();
        setFrameloop("always");
      }
    };

    document.addEventListener("visibilitychange", sync);
    window.addEventListener("focus", sync);
    window.addEventListener("pageshow", sync);
    sync();

    return () => {
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("focus", sync);
      window.removeEventListener("pageshow", sync);
      setFrameloop("always");
    };
  }, [clock, setFrameloop, paused]);

  useFrame((_, delta) => {
    // Ignore tab-switch spikes; track sustained slow/fast frames for adaptive DPR.
    if (delta > 0.2) return;
    if (delta > 1 / 34) {
      slowAccumRef.current += delta;
      fastAccumRef.current = 0;
      if (slowAccumRef.current > 1.2 && dprRef.current > 1) {
        const next = Math.max(1, Number((dprRef.current - 0.25).toFixed(2)));
        dprRef.current = next;
        slowAccumRef.current = 0;
        onDprChange(next);
      }
    } else if (delta < 1 / 52 && dprRef.current < maxDpr) {
      fastAccumRef.current += delta;
      slowAccumRef.current = 0;
      if (fastAccumRef.current > 3.5) {
        const next = Math.min(
          maxDpr,
          Number((dprRef.current + 0.25).toFixed(2)),
        );
        dprRef.current = next;
        fastAccumRef.current = 0;
        onDprChange(next);
      }
    } else {
      slowAccumRef.current = Math.max(0, slowAccumRef.current - delta * 0.5);
    }
  });

  return null;
}

// A soft radial wash painted on the back wall; tinted dynamically by theme so
// it replaces multiple expensive point lights along the back wall.
const BackdropGlow = memo(function BackdropGlow({
  color,
  wallWash,
}: {
  color: string;
  wallWash: string;
}) {
  const texture = useMemo(() => {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const gradient = ctx.createRadialGradient(
      size / 2,
      size * 0.55,
      0,
      size / 2,
      size * 0.55,
      size * 0.5,
    );
    gradient.addColorStop(0, "rgba(255, 255, 255, 0.95)");
    gradient.addColorStop(0.38, "rgba(255, 255, 255, 0.52)");
    gradient.addColorStop(0.75, "rgba(255, 255, 255, 0.16)");
    gradient.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }, []);

  useEffect(() => () => texture?.dispose(), [texture]);

  if (!texture) return null;

  return (
    <group>
      <mesh position={[0, 18, -69.85]}>
        <planeGeometry args={[136, 42]} />
        <meshBasicMaterial
          map={texture}
          color={wallWash}
          transparent
          opacity={0.55}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, 14, -69.8]}>
        <planeGeometry args={[84, 32]} />
        <meshBasicMaterial
          map={texture}
          color={color}
          transparent
          opacity={0.28}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  );
});

// Subtle low-profile studio mat framing the hero laptop and mascots so they
// feel grounded on the floor grid rather than floating over raw lines.
const WorkspaceMat = memo(function WorkspaceMat({
  accent,
}: {
  accent: string;
}) {
  return (
    <group position={[0, 0.03, -4.2]}>
      <mesh>
        <boxGeometry args={[42, 0.06, 21]} />
        <meshLambertMaterial color="#0e1714" />
      </mesh>
      <mesh position={[0, 0.035, 10.52]}>
        <boxGeometry args={[42.12, 0.03, 0.08]} />
        <meshBasicMaterial color={accent} transparent opacity={0.4} />
      </mesh>
      <mesh position={[0, 0.035, -10.52]}>
        <boxGeometry args={[42.12, 0.03, 0.08]} />
        <meshBasicMaterial color={accent} transparent opacity={0.26} />
      </mesh>
    </group>
  );
});

const DustMotes = memo(function DustMotes({ count = 80 }: { count?: number }) {
  const pointsRef = useRef<THREE.Points>(null);

  const positions = useMemo(() => {
    const array = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      array[i * 3] = (Math.random() - 0.5) * 100;
      array[i * 3 + 1] = 1 + Math.random() * 17;
      array[i * 3 + 2] = -55 + Math.random() * 50;
    }
    return array;
  }, [count]);

  useFrame((_, delta) => {
    if (pointsRef.current) pointsRef.current.rotation.y += delta * 0.008;
  });

  return (
    <points ref={pointsRef} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.22}
        color="#a9ddcd"
        transparent
        opacity={0.18}
        depthWrite={false}
        sizeAttenuation
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
});

const ScreenGlow = memo(function ScreenGlow({
  powered,
  color,
}: {
  powered: boolean;
  color: string;
}) {
  const lightRef = useRef<THREE.PointLight>(null);
  const current = useRef(0);

  useFrame(({ clock }, delta) => {
    if (!lightRef.current) return;
    const t = clock.getElapsedTime();
    const target = powered
      ? 9.5 + Math.sin(t * 2.1) * 0.55 + Math.sin(t * 5.7) * 0.18
      : 0;
    current.current = THREE.MathUtils.damp(current.current, target, 6, delta);
    lightRef.current.intensity = current.current;
  });

  return (
    <pointLight
      ref={lightRef}
      position={[0, 6.4, -5.8]}
      color={color}
      intensity={0}
      distance={28}
      decay={2}
    />
  );
});

interface ViewRequest {
  view: PlaygroundViewId;
  nonce: number;
}

const Controls = memo(function Controls({
  viewRequest,
  isMobile,
  onUserOrbit,
}: {
  viewRequest: ViewRequest;
  isMobile: boolean;
  onUserOrbit: () => void;
}) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();

  const animatingRef = useRef(false);
  const desiredPosRef = useRef(new THREE.Vector3(...desktopPosition));
  const desiredTargetRef = useRef(new THREE.Vector3(...desktopTarget));
  const initializedRef = useRef(false);

  // Smoothly damp toward preset camera poses, yielding immediately if the user
  // starts dragging or zooming manually.
  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    if (animatingRef.current) {
      const step = Math.min(delta, 0.1);
      const lambda = 7.2;
      camera.position.x = THREE.MathUtils.damp(
        camera.position.x,
        desiredPosRef.current.x,
        lambda,
        step,
      );
      camera.position.y = THREE.MathUtils.damp(
        camera.position.y,
        desiredPosRef.current.y,
        lambda,
        step,
      );
      camera.position.z = THREE.MathUtils.damp(
        camera.position.z,
        desiredPosRef.current.z,
        lambda,
        step,
      );

      controls.target.x = THREE.MathUtils.damp(
        controls.target.x,
        desiredTargetRef.current.x,
        lambda,
        step,
      );
      controls.target.y = THREE.MathUtils.damp(
        controls.target.y,
        desiredTargetRef.current.y,
        lambda,
        step,
      );
      controls.target.z = THREE.MathUtils.damp(
        controls.target.z,
        desiredTargetRef.current.z,
        lambda,
        step,
      );

      if (
        camera.position.distanceTo(desiredPosRef.current) < 0.03 &&
        controls.target.distanceTo(desiredTargetRef.current) < 0.03
      ) {
        camera.position.copy(desiredPosRef.current);
        controls.target.copy(desiredTargetRef.current);
        animatingRef.current = false;
      }
      controls.update();
    }

    camera.position.x = clamp(
      camera.position.x,
      -ROOM_HALF_W + CAM_PAD,
      ROOM_HALF_W - CAM_PAD,
    );
    camera.position.z = clamp(
      camera.position.z,
      -ROOM_HALF_D + CAM_PAD,
      ROOM_HALF_D - CAM_PAD,
    );
    camera.position.y = clamp(camera.position.y, 1.2, ROOM_HEIGHT - CAM_PAD);

    const target = controls.target as THREE.Vector3;
    target.x = clamp(target.x, -ROOM_HALF_W + CAM_PAD, ROOM_HALF_W - CAM_PAD);
    target.z = clamp(target.z, -ROOM_HALF_D + CAM_PAD, ROOM_HALF_D - CAM_PAD);
    target.y = clamp(target.y, 0.8, ROOM_HEIGHT - CAM_PAD);
  });

  useEffect(() => {
    const pose = getPresetPose(viewRequest.view, isMobile);
    desiredPosRef.current.set(...pose.position);
    desiredTargetRef.current.set(...pose.target);

    if (!initializedRef.current && controlsRef.current) {
      initializedRef.current = true;
      camera.position.set(...pose.position);
      controlsRef.current.target.set(...pose.target);
      controlsRef.current.update();
      return;
    }

    animatingRef.current = true;
  }, [viewRequest, isMobile, camera]);

  const handleControlStart = useCallback(() => {
    if (animatingRef.current) {
      animatingRef.current = false;
    }
    onUserOrbit();
  }, [onUserOrbit]);

  return (
    <OrbitControls
      ref={controlsRef}
      onStart={handleControlStart}
      minPolarAngle={Math.PI / 5}
      maxPolarAngle={Math.PI / 2 - 0.04}
      minDistance={5}
      maxDistance={52}
      enablePan={true}
      enableZoom={true}
      enableRotate={true}
      enableDamping={true}
      dampingFactor={0.07}
      rotateSpeed={0.58}
    />
  );
});

const HOTKEY_VIEWS: Record<string, PlaygroundViewId> = {
  "1": "default",
  "2": "screen",
  "3": "keyboard",
  "4": "gopher",
  "5": "mesh",
  "6": "tux",
  "7": "homelab",
  "8": "arcade",
  "0": "default",
};

const PlaygroundCanvas = memo(function PlaygroundCanvas({
  isMobile,
  theme,
  laptopPowered,
  terminalExpanded,
  activeView,
  viewRequest,
  arcadeActive,
  arcadeSignal,
  onTogglePower,
  onEnterArcade,
  onExitArcade,
  onArcadeHudUpdate,
  onExpandTerminal,
  onUserOrbit,
}: {
  isMobile: boolean;
  theme: StudioThemeId;
  laptopPowered: boolean;
  terminalExpanded: boolean;
  activeView: string;
  viewRequest: ViewRequest;
  arcadeActive: boolean;
  arcadeSignal: { action: ArcadeControlAction; nonce: number } | null;
  onTogglePower: () => void;
  onEnterArcade: () => void;
  onExitArcade: () => void;
  onArcadeHudUpdate: (state: ArcadeHudState) => void;
  onExpandTerminal: () => void;
  onUserOrbit: () => void;
}) {
  const maxDpr = isMobile ? 1.5 : 2;
  const [dpr, setDpr] = useState<number>(maxDpr);

  useEffect(() => {
    setDpr(maxDpr);
  }, [maxDpr]);

  const palette = STUDIO_THEMES[theme];
  const screenFocusedView = activeView === "screen" || activeView === "keyboard";

  return (
    <Canvas
      className="playground"
      dpr={[1, dpr]}
      gl={{
        antialias: true,
        powerPreference: "high-performance",
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 0.96,
      }}
      camera={{
        position: isMobile ? mobilePosition : desktopPosition,
        fov: 45,
      }}
      onPointerMissed={() => emitLaptopFocus(false)}
    >
      <Suspense fallback={null}>
        <SceneLifecycle
          paused={terminalExpanded}
          maxDpr={maxDpr}
          onDprChange={setDpr}
        />
        <fog attach="fog" args={["#07100d", 85, 250]} />
        <ambientLight color={"#d7e6e0"} intensity={0.28} />
        <hemisphereLight args={["#73998c", "#1e2b26", 0.45]} />
        <RoomStructure />
        <RoomProps theme={theme} />
        <BackdropGlow color={palette.primary} wallWash={palette.wallWash} />
        <DustMotes count={isMobile ? 45 : 85} />
        <StudioEnvironment intensity={0.45} />

        {/* Key — warm, high front-right */}
        <directionalLight
          position={[16, 28, 20]}
          intensity={1.95}
          color="#fff1dd"
        />
        {/* Fill — soft and cool from the front-left */}
        <directionalLight
          position={[-18, 14, 12]}
          intensity={0.68}
          color="#7fb6d9"
        />
        {/* Rim — theme accent from behind, separates silhouettes from the room */}
        <directionalLight
          position={[0, 18, -30]}
          intensity={1.08}
          color={palette.rim}
        />

        <group position={[0, 0, 0]}>
          <WorkspaceMat accent={palette.primary} />
          <Grid
            position={[0, 0.1, 0]}
            args={[75, 75]}
            cellSize={0.5}
            cellThickness={0.5}
            cellColor="#0e2933"
            sectionSize={2}
            sectionThickness={1}
            sectionColor="#164452"
            fadeDistance={100}
            fadeStrength={1.15}
            followCamera={false}
            infiniteGrid={true}
          />
          {/* Baked once (frames={1}) so contact shadows never re-render the
              entire scene every animation frame. */}
          <ContactShadows
            position={[0, 0.08, 0]}
            frames={1}
            opacity={0.52}
            scale={50}
            blur={2.4}
            far={20}
            resolution={isMobile ? 256 : 512}
            color="#000000"
          />
        </group>

        <LaptopG14Model
          scale={5}
          powered={laptopPowered}
          keyHue={palette.keyHue}
          isMobile={isMobile}
          onPowerToggle={onTogglePower}
        />
        <ScreenGlow powered={laptopPowered} color={palette.bright} />
        <AnimatedGopherModel
          scale={3}
          rotation={[0, 0.5, 0]}
          position={[-11.8, 5.9, -10.8]}
        />
        <Tux scale={0.12} position={[12, 0, -10]} rotation={[0, -0.5, 0]} />
        <MeshConsole theme={theme} active={activeView === "mesh"} />
        <ArcadeCabinet
          theme={theme}
          active={arcadeActive}
          onActivate={onEnterArcade}
          onExit={onExitArcade}
          onHudUpdate={onArcadeHudUpdate}
          controlSignal={arcadeSignal}
        />
        <FerrisCrab
          scale={11}
          position={[-10.6, 0, 0.4]}
          rotation={[0, 0.7, 0]}
        />
        <Screen
          powered={laptopPowered && !terminalExpanded}
          hidden={terminalExpanded}
          isFocusedView={screenFocusedView}
          onExpandTerminal={onExpandTerminal}
        />
        <Controls
          viewRequest={viewRequest}
          isMobile={isMobile}
          onUserOrbit={onUserOrbit}
        />
      </Suspense>
    </Canvas>
  );
});

function PlaygroundContent() {
  const isMobile = useIsMobile();
  const [viewRequest, setViewRequest] = useState<ViewRequest>({
    view: "default",
    nonce: 0,
  });
  const [activeView, setActiveView] = useState<string>("default");
  const [laptopPowered, setLaptopPowered] = useState(true);
  const [soundOn, setSoundOn] = useState(false);
  const [theme, setTheme] = useState<StudioThemeId>(() => getStudioTheme());
  const [arcadeActive, setArcadeActive] = useState(false);
  const [arcadeHud, setArcadeHud] = useState<ArcadeHudState>({
    phase: "attract",
    score: 0,
    best: 0,
    newBest: false,
  });
  const [arcadeSignal, setArcadeSignal] = useState<{
    action: ArcadeControlAction;
    nonce: number;
  } | null>(null);
  const arcadeSignalNonceRef = useRef(0);
  const [terminalExpanded, setTerminalExpanded] = useState(false);

  const handleTogglePower = useCallback(() => {
    setLaptopPowered((on) => !on);
  }, []);

  const handleExpandTerminal = useCallback(() => {
    setArcadeActive(false);
    setArcadeSignal(null);
    setLaptopPowered(true);
    setTerminalExpanded(true);
  }, []);

  const handleViewChange = useCallback((view: PlaygroundViewId) => {
    setActiveView(view);
    setViewRequest((prev) => ({ view, nonce: prev.nonce + 1 }));
    if (view === "arcade") {
      emitLaptopFocus(false);
      setTerminalExpanded(false);
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      setArcadeActive(true);
    } else {
      setArcadeActive(false);
      setArcadeSignal(null);
      if (view !== "screen" && view !== "keyboard") {
        emitLaptopFocus(false);
      }
    }
  }, []);

  const enterArcade = useCallback(() => {
    handleViewChange("arcade");
  }, [handleViewChange]);

  const exitArcade = useCallback(() => {
    handleViewChange("default");
  }, [handleViewChange]);

  const sendArcadeControl = useCallback((action: ArcadeControlAction) => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    arcadeSignalNonceRef.current += 1;
    setArcadeSignal({ action, nonce: arcadeSignalNonceRef.current });
  }, []);

  const handleUserOrbit = useCallback(() => {
    setActiveView((current) => (current === "custom" ? current : "custom"));
    setArcadeActive(false);
    setArcadeSignal(null);
    emitLaptopFocus(false);
  }, []);

  const handleSoundToggle = useCallback(() => {
    setSoundOn((prev) => {
      const next = !prev;
      setKeySoundEnabled(next);
      return next;
    });
  }, []);

  const handleCycleTheme = useCallback(() => {
    const idx = STUDIO_THEME_ORDER.indexOf(theme);
    const next = STUDIO_THEME_ORDER[(idx + 1) % STUDIO_THEME_ORDER.length];
    emitStudioTheme(next);
  }, [theme]);

  const handleInjectChaos = useCallback(() => {
    handleViewChange("mesh");
    emitMeshChaos();
  }, [handleViewChange]);

  const handleRunStack = useCallback(() => {
    setLaptopPowered(true);
    handleViewChange("screen");
    emitLaptopFocus(true);
    setTimeout(() => emitRunCommand("stack"), 120);
  }, [handleViewChange]);

  // Listen for camera / theme / game triggers emitted from 3D props, shell, or Command Palette.
  useEffect(() => onCameraView((view) => handleViewChange(view)), [handleViewChange]);
  useEffect(() => onStudioTheme((next) => setTheme(next)), []);
  useEffect(
    () =>
      onOpenGame((game) => {
        if (game === "snake") {
          enterArcade();
        }
      }),
    [enterArcade],
  );

  // Room keyboard shortcuts (only active when terminal, arcade & modals are not focused).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (terminalExpanded) {
        if (event.key === "Escape") {
          event.preventDefault();
          setTerminalExpanded(false);
        }
        return;
      }
      if (arcadeActive) return;
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        isLaptopTerminalFocused() ||
        isExternalUiFocused(event.target)
      ) {
        return;
      }

      const mapped = HOTKEY_VIEWS[event.key];
      if (mapped) {
        event.preventDefault();
        handleViewChange(mapped);
        return;
      }
      if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        handleViewChange("default");
        return;
      }
      if (event.key === "/") {
        event.preventDefault();
        setLaptopPowered(true);
        handleViewChange("screen");
        emitLaptopFocus(true);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleViewChange, arcadeActive, terminalExpanded]);

  return (
    <div className="playground-container">
      <PlaygroundHud
        activeView={activeView}
        laptopPowered={laptopPowered}
        theme={theme}
        onViewChange={handleViewChange}
        onOpenSnake={enterArcade}
        onExpandTerminal={handleExpandTerminal}
        onRunStack={handleRunStack}
        onInjectChaos={handleInjectChaos}
      />

      <CameraControlsUI
        activeView={activeView}
        laptopPowered={laptopPowered}
        soundOn={soundOn}
        theme={theme}
        onViewChange={handleViewChange}
        onPowerToggle={handleTogglePower}
        onSoundToggle={handleSoundToggle}
        onCycleTheme={handleCycleTheme}
      />

      <PlaygroundCanvas
        isMobile={isMobile}
        theme={theme}
        laptopPowered={laptopPowered}
        terminalExpanded={terminalExpanded}
        activeView={activeView}
        viewRequest={viewRequest}
        arcadeActive={arcadeActive}
        arcadeSignal={arcadeSignal}
        onTogglePower={handleTogglePower}
        onEnterArcade={enterArcade}
        onExitArcade={exitArcade}
        onArcadeHudUpdate={setArcadeHud}
        onExpandTerminal={handleExpandTerminal}
        onUserOrbit={handleUserOrbit}
      />

      <Loading />

      {terminalExpanded && (
        <div
          className="expanded-terminal-overlay"
          role="dialog"
          aria-label="Expanded laptop terminal"
          onClick={() => setTerminalExpanded(false)}
        >
          <div
            className="expanded-terminal-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <Tmux
              focused={true}
              isExpanded={true}
              onExpandTerminal={() => setTerminalExpanded(false)}
            />
          </div>
        </div>
      )}

      {arcadeActive && (
        <div
          className="arcade-bar"
          role="region"
          aria-label="3D Arcade Snake controls"
        >
          <div className="arcade-bar__info">
            <span className="arcade-bar__title">
              <FaGamepad aria-hidden />
              <span>./snake</span>
            </span>
            <span className="arcade-bar__stat">
              score <b>{arcadeHud.score}</b>
            </span>
            <span className="arcade-bar__stat arcade-bar__stat--best">
              best <b>{arcadeHud.best}</b>
            </span>
            <span className="arcade-bar__keys">WASD / ↑↓←→</span>
          </div>

          <div className="arcade-bar__dpad" aria-label="Directional controls">
            <button
              type="button"
              className="arcade-bar__dir"
              onPointerDown={() => sendArcadeControl("left")}
              aria-label="Left"
            >
              <FaChevronLeft />
            </button>
            <button
              type="button"
              className="arcade-bar__dir"
              onPointerDown={() => sendArcadeControl("up")}
              aria-label="Up"
            >
              <FaChevronUp />
            </button>
            <button
              type="button"
              className="arcade-bar__dir"
              onPointerDown={() => sendArcadeControl("down")}
              aria-label="Down"
            >
              <FaChevronDown />
            </button>
            <button
              type="button"
              className="arcade-bar__dir"
              onPointerDown={() => sendArcadeControl("right")}
              aria-label="Right"
            >
              <FaChevronRight />
            </button>
          </div>

          <div className="arcade-bar__actions">
            {arcadeHud.phase === "playing" ? (
              <button
                type="button"
                className="hud-pill"
                onClick={() => sendArcadeControl("pause")}
                title="Pause (P)"
              >
                <FaPause aria-hidden />
                <span>Pause</span>
              </button>
            ) : (
              <button
                type="button"
                className="hud-pill hud-pill--primary"
                onClick={() => sendArcadeControl("start")}
                title="Start / Resume (Space)"
              >
                <FaPlay aria-hidden />
                <span>
                  {arcadeHud.phase === "paused"
                    ? "Resume"
                    : arcadeHud.phase === "gameover"
                      ? "Again"
                      : "Start"}
                </span>
              </button>
            )}
            <button
              type="button"
              className="hud-pill"
              onClick={exitArcade}
              title="Exit arcade view (Esc)"
            >
              <FaTimes aria-hidden />
              <span>Esc</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Playground() {
  return (
    <GameStatsProvider>
      <PlaygroundContent />
    </GameStatsProvider>
  );
}
