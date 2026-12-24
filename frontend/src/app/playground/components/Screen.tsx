"use client";

import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { memo, useEffect, useRef, useState } from "react";
import * as THREE from "three";

import "./screen.scss";
import Tmux from "./Terminal/Tmux";
import { emitCameraView, onLaptopFocus } from "./laptopInput";

const SCREEN_POS = new THREE.Vector3(0, 5.72, -7.16);
const SCREEN_ROT_X = -0.34;
// Forward normal of a +Z plane tilted backward by SCREEN_ROT_X around X.
const SCREEN_NORMAL = new THREE.Vector3(
  0,
  Math.sin(-SCREEN_ROT_X),
  Math.cos(-SCREEN_ROT_X),
);
const TO_CAMERA = new THREE.Vector3();

function Screen({
  powered = true,
  hidden = false,
  isFocusedView = false,
  onExpandTerminal,
}: {
  powered?: boolean;
  hidden?: boolean;
  isFocusedView?: boolean;
  onExpandTerminal?: () => void;
}) {
  const [focused, setFocused] = useState<boolean>(false);
  const [booting, setBooting] = useState<boolean>(false);
  const blockRef = useRef<HTMLDivElement>(null);
  const wasPowered = useRef<boolean>(powered);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const visibleRef = useRef<boolean>(true);

  useEffect(() => onLaptopFocus((next) => setFocused(next)), []);

  // Auto-focus when the user switches directly into Screen or Keys view.
  useEffect(() => {
    if (isFocusedView && powered) {
      setFocused(true);
    }
  }, [isFocusedView, powered]);

  // Brief CRT/phosphor wake flash when turning the laptop back on.
  useEffect(() => {
    if (powered && !wasPowered.current) {
      setBooting(true);
      const timer = setTimeout(() => setBooting(false), 480);
      wasPowered.current = powered;
      return () => clearTimeout(timer);
    }
    if (!powered) {
      setFocused(false);
    }
    wasPowered.current = powered;
  }, [powered]);

  // Keep DOM visibility synced whenever powered state changes or the portal
  // mounts so HMR / power toggles can never leave the screen stuck hidden.
  useEffect(() => {
    const el = blockRef.current;
    if (!el) return;
    visibleRef.current = true;
    el.style.visibility = "visible";
    el.style.pointerEvents = powered ? "auto" : "none";
  }, [powered]);

  // Front-face visibility check replaces drei's raycast `occlude`, which
  // flickers at grazing angles when rays clip the laptop lid bezel.
  useFrame(({ camera }) => {
    const el = blockRef.current;
    if (!el || hidden) return;
    TO_CAMERA.copy(camera.position).sub(SCREEN_POS);
    const frontFacing = TO_CAMERA.dot(SCREEN_NORMAL) >= 0;
    if (frontFacing !== visibleRef.current) {
      visibleRef.current = frontFacing;
      el.style.visibility = frontFacing ? "visible" : "hidden";
      el.style.pointerEvents = frontFacing && powered ? "auto" : "none";
    }
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerStart.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStart.current;
    pointerStart.current = null;
    if (!start || !powered) return;
    const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    if (dist < 6) {
      setFocused(true);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    // Isolate scrollback scrolling from OrbitControls zoom whenever the user
    // is actively using the screen.
    if (powered && (focused || isFocusedView)) {
      e.stopPropagation();
    }
  };

  if (hidden) return null;

  return (
    <Html
      scale={0.5}
      rotation={[SCREEN_ROT_X, 0, 0]}
      position={[SCREEN_POS.x, SCREEN_POS.y, SCREEN_POS.z]}
      transform
      zIndexRange={[20, 1]}
      pointerEvents={powered ? "auto" : "none"}
    >
      <div
        ref={blockRef}
        className={`screen-block${powered ? "" : " screen-block--off"}${
          focused && powered ? " screen-block--focused" : ""
        }${booting ? " screen-block--booting" : ""}`}
        draggable={false}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onDoubleClick={() => {
          if (!powered) return;
          emitCameraView("screen");
          setFocused(true);
        }}
        onWheel={handleWheel}
      >
        <div className="wrapper" draggable={false} aria-hidden={!powered}>
          <Tmux
            focused={focused && powered}
            isFocusedView={isFocusedView}
            onZoomScreen={() => {
              emitCameraView("screen");
              setFocused(true);
            }}
            onExpandTerminal={onExpandTerminal}
          />
        </div>
        {powered && !focused && !isFocusedView && (
          <button
            type="button"
            className="screen-hint"
            onClick={(e) => {
              e.stopPropagation();
              emitCameraView("screen");
              setFocused(true);
            }}
          >
            click to type · double-click to zoom
          </button>
        )}
        <div className="screen-off" aria-hidden />
      </div>
    </Html>
  );
}

export default memo(Screen);
