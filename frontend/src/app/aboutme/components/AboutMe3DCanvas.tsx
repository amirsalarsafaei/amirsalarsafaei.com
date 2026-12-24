"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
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

const DUMMY = new THREE.Object3D();
const SCRATCH_COLOR = new THREE.Color();

function Loading() {
  return (
    <div className={styles.loading}>
      <span>Loading 3D homelab…</span>
    </div>
  );
}

function VisibilityPause({ inView }: { inView: boolean }) {
  const clock = useThree((state) => state.clock);
  const setFrameloop = useThree((state) => state.setFrameloop);
  const inViewRef = useRef(inView);
  inViewRef.current = inView;

  useEffect(() => {
    const sync = () => {
      if (document.visibilityState === "hidden" || !inViewRef.current) {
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
  }, [clock, setFrameloop, inView]);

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
  const instRef = useRef<THREE.InstancedMesh>(null);
  const baseColors = useMemo(
    () => LED_SLOTS.map((slot) => new THREE.Color(slot.color)),
    [],
  );

  useEffect(() => {
    const mesh = instRef.current;
    if (!mesh) return;
    LED_SLOTS.forEach((slot, idx) => {
      DUMMY.position.set(slot.x, slot.y, 0.56);
      DUMMY.rotation.set(0, 0, 0);
      DUMMY.scale.set(1, 1, 1);
      DUMMY.updateMatrix();
      mesh.setMatrixAt(idx, DUMMY.matrix);
      mesh.setColorAt(idx, baseColors[idx]);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [baseColors]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (pulseRef.current) {
      pulseRef.current.intensity = 6.2 + Math.sin(t * 1.4) * 1.1;
    }
    const mesh = instRef.current;
    if (!mesh) return;
    for (let idx = 0; idx < LED_SLOTS.length; idx++) {
      const slot = LED_SLOTS[idx];
      const blink =
        0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * slot.speed + idx * 1.9));
      SCRATCH_COLOR.copy(baseColors[idx]).multiplyScalar(blink);
      mesh.setColorAt(idx, SCRATCH_COLOR);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <group rotation={[0, -0.35, 0]}>
      <pointLight
        ref={pulseRef}
        position={[0, 1.5, 1.65]}
        color="#43d9ad"
        intensity={6.2}
        distance={7}
        decay={2}
      />
      <instancedMesh
        ref={instRef}
        args={[undefined, undefined, LED_SLOTS.length]}
        frustumCulled={false}
      >
        <sphereGeometry args={[0.022, 6, 6]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

useGLTF.preload(RACK_MODEL);

export default function AboutMe3DCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);

  // Pause the WebGL render loop whenever the canvas scrolls out of view.
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        setInView(entries[0]?.isIntersecting ?? true);
      },
      { rootMargin: "120px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={containerRef} className={styles.canvasContainer}>
      <Suspense fallback={<Loading />}>
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [3.2, 2.35, 4.4], fov: 36 }}
          gl={{
            antialias: true,
            powerPreference: "high-performance",
            toneMapping: THREE.ACESFilmicToneMapping,
          }}
        >
          <VisibilityPause inView={inView} />
          <color attach="background" args={["#070c0b"]} />
          <fog attach="fog" args={["#070c0b", 8, 22]} />
          <StudioEnvironment intensity={0.48} />

          <ambientLight intensity={0.38} />
          <directionalLight
            position={[4, 6, 5]}
            intensity={1.75}
            color="#d6f0e6"
          />
          <directionalLight
            position={[-4, 3, -3]}
            intensity={0.85}
            color="#4fc3f7"
          />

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
            resolution={256}
            color="#000000"
          />

          <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[1.05, 1.12, 32]} />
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
