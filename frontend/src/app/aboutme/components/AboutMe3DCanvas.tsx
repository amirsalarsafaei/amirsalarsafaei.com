"use client";

import { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  ContactShadows,
  Grid,
  OrbitControls,
  useGLTF,
} from "@react-three/drei";
import * as THREE from "three";
import StudioEnvironment from "../../playground/components/StudioEnvironment";
import styles from "../page.module.scss";

const RACK_MODEL = "/models/sourced/NetworkServerRack/NetworkServerRack.glb";
const RACK_TARGET_HEIGHT = 2.7;

function Loading() {
  return (
    <div className={styles.loading}>
      <span>Loading 3D homelab…</span>
    </div>
  );
}

function VisibilityPause() {
  const clock = useThree((state) => state.clock);
  const setFrameloop = useThree((state) => state.setFrameloop);

  useEffect(() => {
    const sync = () => {
      if (document.visibilityState === "hidden") {
        setFrameloop("never");
      } else {
        clock.oldTime = performance.now();
        setFrameloop("always");
      }
    };
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      document.removeEventListener("visibilitychange", sync);
      setFrameloop("always");
    };
  }, [clock, setFrameloop]);

  return null;
}

function HeroRack() {
  const { scene } = useGLTF(RACK_MODEL);

  const fitted = useMemo(() => {
    const clone = scene.clone(true);
    const bounds = new THREE.Box3().setFromObject(clone);
    const size = bounds.getSize(new THREE.Vector3());
    if (size.y > 0) {
      clone.scale.setScalar(RACK_TARGET_HEIGHT / size.y);
    }
    const nextBounds = new THREE.Box3().setFromObject(clone);
    const center = nextBounds.getCenter(new THREE.Vector3());
    clone.position.set(-center.x, -nextBounds.min.y, -center.z);
    return clone;
  }, [scene]);

  return <primitive object={fitted} rotation={[0, -0.35, 0]} />;
}

const LED_SLOTS: { y: number; x: number; color: string; speed: number }[] = [
  { y: 2.28, x: -0.34, color: "#43d9ad", speed: 2.3 },
  { y: 2.02, x: -0.34, color: "#5ef2c2", speed: 3.7 },
  { y: 1.72, x: -0.34, color: "#4fc3f7", speed: 1.8 },
  { y: 1.44, x: -0.34, color: "#43d9ad", speed: 4.4 },
  { y: 1.12, x: -0.34, color: "#ffcc66", speed: 1.3 },
  { y: 0.78, x: -0.34, color: "#43d9ad", speed: 3.1 },
];

function RackBeacon() {
  const pulseRef = useRef<THREE.PointLight>(null);
  const dotRefs = useRef<(THREE.MeshBasicMaterial | null)[]>([]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (pulseRef.current) {
      pulseRef.current.intensity = 5.5 + Math.sin(t * 1.4) * 1.1;
    }
    LED_SLOTS.forEach((slot, idx) => {
      const mat = dotRefs.current[idx];
      if (!mat) return;
      const blink = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * slot.speed + idx * 1.9));
      mat.opacity = blink;
    });
  });

  return (
    <group rotation={[0, -0.35, 0]}>
      <pointLight
        ref={pulseRef}
        position={[0, 1.5, 1.65]}
        color="#43d9ad"
        intensity={5.5}
        distance={7}
        decay={2}
      />
      {LED_SLOTS.map((slot, idx) => (
        <mesh key={slot.y} position={[slot.x, slot.y, 0.56]}>
          <sphereGeometry args={[0.022, 8, 8]} />
          <meshBasicMaterial
            ref={(el) => {
              dotRefs.current[idx] = el;
            }}
            color={slot.color}
            transparent
            opacity={0.9}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

useGLTF.preload(RACK_MODEL);

export default function AboutMe3DCanvas() {
  return (
    <div className={styles.canvasContainer}>
      <Suspense fallback={<Loading />}>
        <Canvas
          dpr={[1, 2]}
          camera={{ position: [3.2, 2.35, 4.4], fov: 36 }}
          gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
        >
          <VisibilityPause />
          <color attach="background" args={["#070c0b"]} />
          <fog attach="fog" args={["#070c0b", 8, 22]} />
          <StudioEnvironment intensity={0.45} />

          <ambientLight intensity={0.32} />
          <directionalLight
            position={[4, 6, 5]}
            intensity={1.55}
            color="#d6f0e6"
          />
          <directionalLight
            position={[-4, 3, -3]}
            intensity={0.55}
            color="#43d9ad"
          />
          <pointLight position={[-3.5, 2.2, 2.5]} intensity={6} color="#43d9ad" />
          <pointLight position={[3.2, 2.8, -2.5]} intensity={10} color="#4fc3f7" />

          <HeroRack />
          <RackBeacon />

          <Grid
            position={[0, -0.01, 0]}
            args={[24, 24]}
            cellSize={0.4}
            cellThickness={0.5}
            cellColor="#13332d"
            sectionSize={2}
            sectionThickness={1}
            sectionColor="#2bbc8a"
            fadeDistance={16}
            fadeStrength={1.6}
            infiniteGrid
          />
          <ContactShadows
            position={[0, 0.005, 0]}
            frames={1}
            opacity={0.55}
            scale={10}
            blur={2.2}
            far={5}
            color="#000000"
          />

          <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[1.05, 1.12, 48]} />
            <meshBasicMaterial
              color="#43d9ad"
              transparent
              opacity={0.28}
              depthWrite={false}
            />
          </mesh>

          <OrbitControls
            target={[0, RACK_TARGET_HEIGHT * 0.48, 0]}
            enablePan={false}
            enableZoom={false}
            enableRotate
            enableDamping
            dampingFactor={0.06}
            autoRotate
            autoRotateSpeed={0.65}
            minPolarAngle={Math.PI / 3.4}
            maxPolarAngle={Math.PI / 1.95}
          />
        </Canvas>
      </Suspense>
      <div className={styles.coreCaption}>
        <span>~/homelab · drag to inspect</span>
        <span>go · rust · nixos</span>
      </div>
    </div>
  );
}
