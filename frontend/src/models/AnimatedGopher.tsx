"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Group, MathUtils, Mesh, Vector3 } from "three";
import { useEffect, useRef } from "react";
import type { GLTFResult } from "@/models/Gopher";

interface AnimatedGopherProps {
  scale?: number;
  rotation?: [number, number, number];
  position?: [number, number, number];
}

// Reused across frames to avoid per-frame allocations inside useFrame.
const SCRATCH_LEFT_EYE = new Vector3();
const SCRATCH_RIGHT_EYE = new Vector3();
const SCRATCH_RAY = new Vector3();
const SCRATCH_TARGET = new Vector3();
const SCRATCH_LOOK_LEFT = new Vector3();
const SCRATCH_LOOK_RIGHT = new Vector3();

export default function AnimatedGopherModel(props: AnimatedGopherProps) {
  const modelRef = useRef<Group>(null);
  const partsRef = useRef<{
    leftHand: Mesh | null;
    leftEye: Mesh | null;
    rightEye: Mesh | null;
    leftPupil: Mesh | null;
    rightPupil: Mesh | null;
  }>({
    leftHand: null,
    leftEye: null,
    rightEye: null,
    leftPupil: null,
    rightPupil: null,
  });

  const { nodes, materials } = useGLTF(
    "/gopher.glb",
    true,
  ) as unknown as GLTFResult;

  useEffect(() => {
    const root = modelRef.current;
    if (!root) return;
    partsRef.current = {
      leftHand: root.getObjectByName("left_hand") as Mesh | null,
      leftEye: root.getObjectByName("left_eye") as Mesh | null,
      rightEye: root.getObjectByName("right_eye") as Mesh | null,
      leftPupil: root.getObjectByName("left_pupil") as Mesh | null,
      rightPupil: root.getObjectByName("right_pupil") as Mesh | null,
    };
  }, []);

  useFrame((state, delta) => {
    const { leftHand, leftEye, rightEye, leftPupil, rightPupil } =
      partsRef.current;
    if (leftHand) {
      leftHand.rotation.y =
        0.09 + Math.sin(state.clock.elapsedTime * 2.1) * 0.65;
    }

    if (leftEye && rightEye && leftPupil && rightPupil) {
      const pointer = state.pointer;

      leftEye.getWorldPosition(SCRATCH_LEFT_EYE);
      rightEye.getWorldPosition(SCRATCH_RIGHT_EYE);

      SCRATCH_RAY.set(pointer.x, pointer.y, 0.5).unproject(state.camera);
      SCRATCH_RAY.sub(state.camera.position).normalize();
      const distance =
        Math.abs(SCRATCH_RAY.z) > 1e-4
          ? -state.camera.position.z / SCRATCH_RAY.z
          : 15;
      SCRATCH_TARGET.copy(state.camera.position).addScaledVector(
        SCRATCH_RAY,
        distance,
      );

      if (state.size.width <= 768) {
        SCRATCH_TARGET.x += pointer.x * 20;
        SCRATCH_TARGET.y += pointer.y * 20;
      }

      SCRATCH_LOOK_LEFT.copy(SCRATCH_TARGET).sub(SCRATCH_LEFT_EYE);
      SCRATCH_LOOK_RIGHT.copy(SCRATCH_TARGET).sub(SCRATCH_RIGHT_EYE);

      const maxOffset = 0.15;
      const dampStep = Math.min(delta, 0.1);

      leftEye.rotation.x = -0.295;
      leftEye.rotation.y = -0.285;

      const targetLeftX =
        -0.255 + MathUtils.clamp(SCRATCH_LOOK_LEFT.x * 0.05, -maxOffset, maxOffset);
      const targetLeftY =
        0.994 + MathUtils.clamp(SCRATCH_LOOK_LEFT.y * 0.05, -maxOffset, maxOffset);
      leftPupil.position.x = MathUtils.damp(
        leftPupil.position.x,
        targetLeftX,
        10,
        dampStep,
      );
      leftPupil.position.y = MathUtils.damp(
        leftPupil.position.y,
        targetLeftY,
        10,
        dampStep,
      );
      leftPupil.rotation.x = -0.296;
      leftPupil.rotation.y = -0.009;

      rightEye.rotation.x = -0.282;
      rightEye.rotation.y = 0.265;

      const targetRightX =
        0.788 + MathUtils.clamp(SCRATCH_LOOK_RIGHT.x * 0.05, -maxOffset, maxOffset);
      const targetRightY =
        0.871 + MathUtils.clamp(SCRATCH_LOOK_RIGHT.y * 0.05, -maxOffset, maxOffset);
      rightPupil.position.x = MathUtils.damp(
        rightPupil.position.x,
        targetRightX,
        10,
        dampStep,
      );
      rightPupil.position.y = MathUtils.damp(
        rightPupil.position.y,
        targetRightY,
        10,
        dampStep,
      );
      rightPupil.rotation.x = 0.015;
      rightPupil.rotation.y = -0.07;
    }
  });

  return (
    <group ref={modelRef} {...props} dispose={null}>
      <mesh
        name="Object_4"
        geometry={nodes.Object_4.geometry}
        material={materials["Material.009"]}
      />
      <mesh
        name="Object_14"
        geometry={nodes.Object_14.geometry}
        material={materials["Material.012"]}
        position={[0.213, 0.124, 1.032]}
        rotation={[-0.001, 0, -0.049]}
        scale={0.102}
      />
      <mesh
        name="left_eye"
        geometry={nodes.left_eye.geometry}
        material={materials["Material.012"]}
        position={[-0.211, 0.885, 0.958]}
        rotation={[-0.295, -0.285, -0.224]}
        scale={0.381}
      />
      <mesh
        name="left_hand"
        geometry={nodes.left_hand.geometry}
        material={materials["Material.010"]}
        position={[-1.101, -0.189, 0.574]}
        rotation={[0.002, 0.086, 0.399]}
        scale={0.176}
      />
      <mesh
        name="left_pupil"
        geometry={nodes.left_pupil.geometry}
        material={materials["Material.011"]}
        position={[-0.255, 0.994, 1.355]}
        rotation={[-0.296, -0.009, -0.05]}
        scale={0.109}
      />
      <mesh
        name="nose_tip001"
        geometry={nodes.nose_tip001.geometry}
        material={materials["Material.011"]}
        position={[0.27, 0.558, 1.192]}
        rotation={[-0.013, -0.006, -0.07]}
        scale={0.14}
      />
      <mesh
        name="right_eye"
        geometry={nodes.right_eye.geometry}
        material={materials["Material.012"]}
        position={[0.746, 0.772, 0.793]}
        rotation={[-0.282, 0.265, -0.036]}
        scale={0.366}
      />
      <mesh
        name="right_hand001"
        geometry={nodes.right_hand001.geometry}
        material={materials["Material.010"]}
        position={[1.287, -0.597, 0.383]}
        rotation={[-0.204, -0.136, 2.012]}
        scale={0.165}
      />
      <mesh
        name="right_pupil"
        geometry={nodes.right_pupil.geometry}
        material={materials["Material.011"]}
        position={[0.788, 0.871, 1.176]}
        rotation={[0.015, -0.07, -0.159]}
        scale={0.109}
      />
      <mesh
        name="Object_6"
        geometry={nodes.Object_6.geometry}
        material={materials["Material.010"]}
        position={[0.215, 0.276, 0.959]}
        scale={0.321}
      />
      <mesh
        name="Object_8"
        geometry={nodes.Object_8.geometry}
        material={materials["Material.009"]}
        position={[-0.568, 1.504, -0.069]}
        scale={0.215}
      />
      <mesh
        name="Object_10"
        geometry={nodes.Object_10.geometry}
        material={materials["Material.009"]}
        position={[0.908, 1.271, -0.095]}
        scale={0.215}
      />
      <mesh
        name="Object_28"
        geometry={nodes.Object_28.geometry}
        material={materials["Material.010"]}
        position={[-0.69, -1.936, -0.067]}
        rotation={[0.309, -0.722, 1.881]}
        scale={0.176}
      />
      <mesh
        name="Object_30"
        geometry={nodes.Object_30.geometry}
        material={materials["Material.010"]}
        position={[0.207, -1.988, -0.077]}
        rotation={[-0.525, -0.486, 0.575]}
        scale={0.176}
      />
      <mesh
        name="Object_32"
        geometry={nodes.Object_32.geometry}
        material={materials["Material.010"]}
        position={[-0.226, -1.234, -0.991]}
        scale={0.192}
      />
    </group>
  );
}

useGLTF.preload("/gopher.glb");
