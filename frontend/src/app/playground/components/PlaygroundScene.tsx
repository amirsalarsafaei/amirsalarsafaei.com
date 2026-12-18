"use client";

import LaptopG14Model from "@/models/LaptopG14Model";
import Tux from "@/models/Tux";
import AnimatedGopherModel from "@/models/AnimatedGopher";
import FerrisCrab from "@/models/FerrisCrab";

import { Canvas, useThree, useFrame } from "@react-three/fiber";
import {
  Suspense,
  useRef,
  useEffect,
  useState,
  useCallback,
  useMemo,
} from "react";
import * as THREE from "three";

// Room bounds — must match the ROOM_* constants in RoomStructure.tsx.
const ROOM_HALF_W = 70;
const ROOM_HALF_D = 70;
const ROOM_HEIGHT = 42;
const CAM_PAD = 6;
import Loading from "./Loading";

import "./PlaygroundScene.scss";
import Screen from "./Screen";
import MusicPlayer from "./MusicPlayer";
import RoomStructure from "./RoomStructure";
import RoomProps from "./RoomProps";
import StudioEnvironment from "./StudioEnvironment";

import { OrbitControls, Grid, ContactShadows } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import CameraControlsUI from "./CameraControlsUI";

type Vec3 = [number, number, number];

const mobilePosition: Vec3 = [0, 15, 50];
const mobileTarget: Vec3 = [0, 10, 0];
const desktopPosition: Vec3 = [0, 15, 25];
const desktopTarget: Vec3 = [0, 10, 0];
const keyboardPosition: Vec3 = [0, 11, 18];
const keyboardTarget: Vec3 = [0, 1.2, -1.5];

const useIsMobile = () => {
  const [isMobile, setIsMobile] = useState(false);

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
  view: string,
  isMobile: boolean,
): { position: Vec3; target: Vec3 } {
  switch (view) {
    case "gopher":
      return {
        position: [2, 10.81, 14.24],
        target: [-2.84, 9.44, 5.96],
      };
    case "music":
      return {
        position: [10.8, 5.2, 10.8],
        target: [17.0, 3.1, -1.2],
      };
    case "tux":
      return {
        position: [2.26, 9.68, 8.74],
        target: [5.67, 8.97, 1.66],
      };
    case "screen":
      return {
        position: [0, 11.4, 10.5],
        target: [0, 8.2, -3.5],
      };
    case "keyboard":
      return {
        position: keyboardPosition,
        target: keyboardTarget,
      };
    default:
      return isMobile
        ? { position: mobilePosition, target: mobileTarget }
        : { position: desktopPosition, target: desktopTarget };
  }
}

// Browsers stop requestAnimationFrame for hidden tabs, so the first frame
// after the tab comes back carries the whole hidden duration as its delta —
// animations snap and anything doing time integration lurches.
function SceneLifecycle() {
  const clock = useThree((state) => state.clock);
  const setFrameloop = useThree((state) => state.setFrameloop);

  useEffect(() => {
    const resume = () => {
      clock.oldTime = performance.now();
      setFrameloop("always");
    };
    const suspend = () => setFrameloop("never");
    const onVisibility = () => {
      if (document.visibilityState === "hidden") suspend();
      else resume();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", resume);
    window.addEventListener("pageshow", resume);
    onVisibility();

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", resume);
      window.removeEventListener("pageshow", resume);
      setFrameloop("always");
    };
  }, [clock, setFrameloop]);

  return null;
}

// A soft radial wash painted on the back wall.
function BackdropGlow() {
  const texture = useMemo(() => {
    const size = 512;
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
    gradient.addColorStop(0, "rgba(67, 217, 173, 0.42)");
    gradient.addColorStop(0.38, "rgba(28, 76, 63, 0.28)");
    gradient.addColorStop(0.75, "rgba(10, 28, 23, 0.1)");
    gradient.addColorStop(1, "rgba(3, 9, 7, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }, []);

  useEffect(() => () => texture?.dispose(), [texture]);

  if (!texture) return null;

  return (
    <mesh position={[0, 18, -69.85]}>
      <planeGeometry args={[134, 42]} />
      <meshBasicMaterial
        map={texture}
        transparent
        opacity={0.55}
        depthWrite={false}
      />
    </mesh>
  );
}

// Subtle low-profile studio mat framing the hero laptop and mascots so they
// feel grounded on the floor grid rather than floating over raw lines.
function WorkspaceMat() {
  return (
    <group position={[0, 0.03, -4.2]}>
      <mesh receiveShadow>
        <boxGeometry args={[32, 0.06, 21]} />
        <meshStandardMaterial
          color="#0e1714"
          roughness={0.88}
          metalness={0.08}
        />
      </mesh>
      <mesh position={[0, 0.035, 10.52]}>
        <boxGeometry args={[32.12, 0.03, 0.08]} />
        <meshBasicMaterial color="#2bbc8a" transparent opacity={0.35} />
      </mesh>
      <mesh position={[0, 0.035, -10.52]}>
        <boxGeometry args={[32.12, 0.03, 0.08]} />
        <meshBasicMaterial color="#2bbc8a" transparent opacity={0.22} />
      </mesh>
    </group>
  );
}

function DustMotes({ count = 90 }: { count?: number }) {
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
}

function ScreenGlow({ powered }: { powered: boolean }) {
  const lightRef = useRef<THREE.PointLight>(null);
  const current = useRef(0);

  useFrame(({ clock }, delta) => {
    if (!lightRef.current) return;
    const t = clock.getElapsedTime();
    const target = powered
      ? 7.5 + Math.sin(t * 2.1) * 0.55 + Math.sin(t * 5.7) * 0.18
      : 0;
    current.current = THREE.MathUtils.damp(current.current, target, 6, delta);
    lightRef.current.intensity = current.current;
  });

  return (
    <pointLight
      ref={lightRef}
      position={[0, 6.4, -6.1]}
      color="#5ef2c2"
      intensity={0}
      distance={24}
      decay={2}
    />
  );
}

interface ViewRequest {
  view: string;
  nonce: number;
}

const Controls = ({
  viewRequest,
  onUserOrbit,
}: {
  viewRequest: ViewRequest;
  onUserOrbit: () => void;
}) => {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const isMobile = useIsMobile();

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
      const lambda = 6.5;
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
        camera.position.distanceTo(desiredPosRef.current) < 0.04 &&
        controls.target.distanceTo(desiredTargetRef.current) < 0.04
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
    camera.position.y = clamp(camera.position.y, 1, ROOM_HEIGHT - CAM_PAD);

    const target = controls.target as THREE.Vector3;
    target.x = clamp(target.x, -ROOM_HALF_W + CAM_PAD, ROOM_HALF_W - CAM_PAD);
    target.z = clamp(target.z, -ROOM_HALF_D + CAM_PAD, ROOM_HALF_D - CAM_PAD);
    target.y = clamp(target.y, 1, ROOM_HEIGHT - CAM_PAD);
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
      minPolarAngle={Math.PI / 4}
      maxPolarAngle={Math.PI / 1.5}
      minDistance={5}
      maxDistance={52}
      enablePan={true}
      enableZoom={true}
      enableRotate={true}
      enableDamping={true}
      dampingFactor={0.06}
      rotateSpeed={0.55}
    />
  );
};

export default function Playground() {
  const isMobile = useIsMobile();
  const [viewRequest, setViewRequest] = useState<ViewRequest>({
    view: "default",
    nonce: 0,
  });
  const [activeView, setActiveView] = useState<string>("default");
  const [laptopPowered, setLaptopPowered] = useState(true);

  const handleViewChange = useCallback((view: string) => {
    setActiveView(view);
    setViewRequest((prev) => ({ view, nonce: prev.nonce + 1 }));
  }, []);

  const handleUserOrbit = useCallback(() => {
    setActiveView((current) => (current === "custom" ? current : "custom"));
  }, []);

  return (
    <div className="playground-container">
      <CameraControlsUI
        activeView={activeView}
        laptopPowered={laptopPowered}
        onViewChange={handleViewChange}
        onPowerToggle={() => setLaptopPowered((on) => !on)}
      />
      <Canvas
        className="playground"
        dpr={[1, 2]}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 0.94,
        }}
        camera={{
          position: isMobile ? mobilePosition : desktopPosition,
          fov: 45,
        }}
      >
        <Suspense fallback={null}>
          <SceneLifecycle />
          <fog attach="fog" args={["#07100d", 85, 250]} />
          <ambientLight color={"#d7e6e0"} intensity={0.16} />
          <hemisphereLight args={["#6b8b80", "#1e2b26", 0.28]} />
          <RoomStructure />
          <RoomProps />
          <BackdropGlow />
          <DustMotes />
          <StudioEnvironment intensity={0.4} />

          {/* Key — warm, high front-right */}
          <directionalLight
            position={[16, 28, 20]}
            intensity={1.35}
            color="#fff1dd"
          />
          {/* Fill — soft and cool from the front-left */}
          <directionalLight
            position={[-18, 14, 12]}
            intensity={0.42}
            color="#7fb6d9"
          />
          {/* Rim — teal from behind, separates silhouettes from the room */}
          <directionalLight
            position={[0, 18, -30]}
            intensity={0.65}
            color="#4fd8b0"
          />
          {/* Soft overhead fill */}
          <pointLight
            position={[0, 26, 4]}
            intensity={55}
            distance={90}
            decay={2}
            color="#cfe4dd"
          />
          {/* Low colour accents on either side of the room */}
          <pointLight
            position={[-38, 10, -14]}
            intensity={55}
            distance={90}
            decay={2}
            color="#2bbc8a"
          />
          <pointLight
            position={[38, 10, -18]}
            intensity={45}
            distance={90}
            decay={2}
            color="#4fc3f7"
          />
          {/* Wall wash behind the laptop */}
          <pointLight
            position={[-36, 20, -58]}
            intensity={170}
            distance={90}
            decay={2}
            color="#2b8372"
          />
          <pointLight
            position={[36, 20, -58]}
            intensity={170}
            distance={90}
            decay={2}
            color="#2b8372"
          />
          {/* Pool of light over the laptop and mascots */}
          <spotLight
            position={[0, 36, 10]}
            angle={0.7}
            penumbra={1}
            intensity={380}
            distance={120}
            decay={2}
            color="#f3fbf7"
          />

          <group position={[0, 0, 0]}>
            <WorkspaceMat />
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
            <ContactShadows
              position={[0, 0.14, 0]}
              opacity={0.52}
              scale={50}
              blur={2.4}
              far={20}
              resolution={512}
              color="#000000"
            />
          </group>

          <LaptopG14Model
            scale={5}
            powered={laptopPowered}
            onPowerToggle={() => setLaptopPowered((on) => !on)}
          />
          <ScreenGlow powered={laptopPowered} />
          <AnimatedGopherModel
            scale={3}
            rotation={[0, 0.5, 0]}
            position={[-12, 7, -10]}
          />
          <Tux scale={0.12} position={[12, 0, -10]} rotation={[0, -0.5, 0]} />
          <MusicPlayer />
          <FerrisCrab
            scale={11}
            position={[-11, 0, 0]}
            rotation={[0, 0.7, 0]}
          />
          <Screen powered={laptopPowered} />
          <Controls
            viewRequest={viewRequest}
            onUserOrbit={handleUserOrbit}
          />
        </Suspense>
      </Canvas>
      <Loading />
    </div>
  );
}
