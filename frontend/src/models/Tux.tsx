"use client";

import { memo, useEffect, useRef } from "react";
import { Group, Mesh, MeshStandardMaterial } from "three";
import { useGLTF } from "@react-three/drei";
import {
  useFrame,
  type ThreeElements,
  type ThreeEvent,
} from "@react-three/fiber";
import { GLTF } from "three-stdlib";
import {
  emitCameraView,
  popPointerCursor,
  pushPointerCursor,
} from "@/app/playground/components/laptopInput";

type GLTFResult = GLTF & {
  nodes: {
    ["Tux-printable_0"]: Mesh;
    ["Tux-printable_1"]: Mesh;
    ["Tux-printable_2"]: Mesh;
  };
  materials: {
    black: MeshStandardMaterial;
    white: MeshStandardMaterial;
    orange: MeshStandardMaterial;
  };
};

function TuxModel(props: ThreeElements["group"]) {
  const { nodes, materials } = useGLTF(
    "/linux-transformed.glb",
    true,
  ) as unknown as GLTFResult;
  const innerRef = useRef<Group>(null);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const hoveredRef = useRef(false);
  const wiggleRef = useRef(0);

  useEffect(() => {
    return () => {
      if (hoveredRef.current) {
        hoveredRef.current = false;
        popPointerCursor();
      }
    };
  }, []);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1);
    const t = clock.elapsedTime;
    wiggleRef.current = Math.max(0, wiggleRef.current - dt * 1.5);
    if (innerRef.current) {
      innerRef.current.rotation.z =
        Math.sin(t * 1.3) * 0.02 + Math.sin(wiggleRef.current * Math.PI * 4) * 0.14;
      innerRef.current.position.y = Math.sin(wiggleRef.current * Math.PI) * 2.4;
    }
  });

  return (
    <group
      {...props}
      dispose={null}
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
          wiggleRef.current = 1;
          emitCameraView("tux");
        }
      }}
    >
      <group ref={innerRef}>
        <mesh
          name="Tux-printable_0"
          geometry={nodes["Tux-printable_0"].geometry}
          material={materials.black}
          position={[0.002, -0.027, -0.719]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
        <mesh
          name="Tux-printable_1"
          geometry={nodes["Tux-printable_1"].geometry}
          material={materials.white}
          position={[0.002, -0.027, -0.719]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
        <mesh
          name="Tux-printable_2"
          geometry={nodes["Tux-printable_2"].geometry}
          material={materials.orange}
          position={[0.002, -0.027, -0.719]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </group>
    </group>
  );
}

export default memo(TuxModel);

useGLTF.preload("/linux-transformed.glb");
