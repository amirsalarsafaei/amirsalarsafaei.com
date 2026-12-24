"use client";

import * as THREE from "three";
import { memo, useEffect, useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import {
  useFrame,
  type ThreeElements,
  type ThreeEvent,
} from "@react-three/fiber";
import {
  emitCameraView,
  emitLaptopFocus,
  emitLaptopKey,
  isExternalUiFocused,
  isLaptopTerminalFocused,
  playKeyClick,
  popPointerCursor,
  pushPointerCursor,
  resetPointerCursor,
} from "@/app/playground/components/laptopInput";

/**
 * The G14 model was split in Blender into a body, an internal shell, a lid,
 * the display, one node per keycap and a separate power button. All keycaps
 * are merged at runtime into a single BufferGeometry driven by a per-key
 * vertex shader uniform array so the entire keyboard renders in 1 draw call
 * and raycasts in O(1) via a faceIndex -> keyIndex lookup table.
 */
const MODEL_URL = "/laptop-g14-interactive.glb";

// Kept in Blender's Z-up coordinates; the outer group lays the model flat.
const MODEL_ROTATION: [number, number, number] = [-1.556, 0, 0];
const KEY_TRAVEL = 0.012;
const POWER_TRAVEL = 0.006;
// Keep a quick click visibly depressed instead of snapping back next frame.
const PRESS_HOLD_MS = 110;
const MAX_KEY_SLOTS = 86;

const KEY_NAMES = [
  // Media row
  "M1",
  "M2",
  "M3",
  "M4",
  // Function row
  "Escape",
  "F1",
  "F2",
  "F3",
  "F4",
  "F5",
  "F6",
  "F7",
  "F8",
  "F9",
  "F10",
  "F11",
  "F12",
  "Delete",
  // Number row
  "Backquote",
  "Digit1",
  "Digit2",
  "Digit3",
  "Digit4",
  "Digit5",
  "Digit6",
  "Digit7",
  "Digit8",
  "Digit9",
  "Digit0",
  "Minus",
  "Equal",
  "Backspace",
  // QWERTY row
  "Tab",
  "KeyQ",
  "KeyW",
  "KeyE",
  "KeyR",
  "KeyT",
  "KeyY",
  "KeyU",
  "KeyI",
  "KeyO",
  "KeyP",
  "BracketLeft",
  "BracketRight",
  "Backslash",
  // Home row
  "CapsLock",
  "KeyA",
  "KeyS",
  "KeyD",
  "KeyF",
  "KeyG",
  "KeyH",
  "KeyJ",
  "KeyK",
  "KeyL",
  "Semicolon",
  "Quote",
  "Enter",
  // Shift row
  "ShiftLeft",
  "KeyZ",
  "KeyX",
  "KeyC",
  "KeyV",
  "KeyB",
  "KeyN",
  "KeyM",
  "Comma",
  "Period",
  "Slash",
  "ShiftRight",
  // Bottom row + arrows
  "ControlLeft",
  "Fn",
  "MetaLeft",
  "AltLeft",
  "Space",
  "AltRight",
  "ControlRight",
  "ArrowLeft",
  "ArrowUp",
  "ArrowDown",
  "ArrowRight",
] as const;

type KeyName = (typeof KEY_NAMES)[number];

const CODE_TO_KEY: Record<string, KeyName> = {
  Escape: "Escape",
  F1: "F1",
  F2: "F2",
  F3: "F3",
  F4: "F4",
  F5: "F5",
  F6: "F6",
  F7: "F7",
  F8: "F8",
  F9: "F9",
  F10: "F10",
  F11: "F11",
  F12: "F12",
  Delete: "Delete",
  Backquote: "Backquote",
  Digit1: "Digit1",
  Digit2: "Digit2",
  Digit3: "Digit3",
  Digit4: "Digit4",
  Digit5: "Digit5",
  Digit6: "Digit6",
  Digit7: "Digit7",
  Digit8: "Digit8",
  Digit9: "Digit9",
  Digit0: "Digit0",
  Minus: "Minus",
  Equal: "Equal",
  Backspace: "Backspace",
  Tab: "Tab",
  KeyQ: "KeyQ",
  KeyW: "KeyW",
  KeyE: "KeyE",
  KeyR: "KeyR",
  KeyT: "KeyT",
  KeyY: "KeyY",
  KeyU: "KeyU",
  KeyI: "KeyI",
  KeyO: "KeyO",
  KeyP: "KeyP",
  BracketLeft: "BracketLeft",
  BracketRight: "BracketRight",
  Backslash: "Backslash",
  IntlBackslash: "Backslash",
  IntlRo: "Backslash",
  CapsLock: "CapsLock",
  KeyA: "KeyA",
  KeyS: "KeyS",
  KeyD: "KeyD",
  KeyF: "KeyF",
  KeyG: "KeyG",
  KeyH: "KeyH",
  KeyJ: "KeyJ",
  KeyK: "KeyK",
  KeyL: "KeyL",
  Semicolon: "Semicolon",
  Quote: "Quote",
  Enter: "Enter",
  NumpadEnter: "Enter",
  ShiftLeft: "ShiftLeft",
  KeyZ: "KeyZ",
  KeyX: "KeyX",
  KeyC: "KeyC",
  KeyV: "KeyV",
  KeyB: "KeyB",
  KeyN: "KeyN",
  KeyM: "KeyM",
  Comma: "Comma",
  Period: "Period",
  Slash: "Slash",
  ShiftRight: "ShiftRight",
  ControlLeft: "ControlLeft",
  MetaLeft: "MetaLeft",
  AltLeft: "AltLeft",
  Space: "Space",
  AltRight: "AltRight",
  ControlRight: "ControlRight",
  ArrowLeft: "ArrowLeft",
  ArrowUp: "ArrowUp",
  ArrowDown: "ArrowDown",
  ArrowRight: "ArrowRight",
};

const LETTER_CHARS: Record<string, string> = {
  KeyA: "a",
  KeyB: "b",
  KeyC: "c",
  KeyD: "d",
  KeyE: "e",
  KeyF: "f",
  KeyG: "g",
  KeyH: "h",
  KeyI: "i",
  KeyJ: "j",
  KeyK: "k",
  KeyL: "l",
  KeyM: "m",
  KeyN: "n",
  KeyO: "o",
  KeyP: "p",
  KeyQ: "q",
  KeyR: "r",
  KeyS: "s",
  KeyT: "t",
  KeyU: "u",
  KeyV: "v",
  KeyW: "w",
  KeyX: "x",
  KeyY: "y",
  KeyZ: "z",
};

const BASE_CHARS: Record<string, string> = {
  Backquote: "`",
  Digit1: "1",
  Digit2: "2",
  Digit3: "3",
  Digit4: "4",
  Digit5: "5",
  Digit6: "6",
  Digit7: "7",
  Digit8: "8",
  Digit9: "9",
  Digit0: "0",
  Minus: "-",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Space: " ",
};

const SHIFT_CHARS: Record<string, string> = {
  Backquote: "~",
  Digit1: "!",
  Digit2: "@",
  Digit3: "#",
  Digit4: "$",
  Digit5: "%",
  Digit6: "^",
  Digit7: "&",
  Digit8: "*",
  Digit9: "(",
  Digit0: ")",
  Minus: "_",
  Equal: "+",
  BracketLeft: "{",
  BracketRight: "}",
  Backslash: "|",
  Semicolon: ":",
  Quote: '"',
  Comma: "<",
  Period: ">",
  Slash: "?",
  Space: " ",
};

const ACTION_KEYS = new Set<KeyName>([
  "Enter",
  "Backspace",
  "Delete",
  "Tab",
  "Escape",
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
]);

function charFor(
  name: KeyName,
  shift: boolean,
  caps: boolean,
): string | undefined {
  const letter = LETTER_CHARS[name];
  if (letter) {
    // Shift and Caps Lock cancel each other, as on a real keyboard.
    return shift !== caps ? letter.toUpperCase() : letter;
  }
  if (shift && SHIFT_CHARS[name]) return SHIFT_CHARS[name];
  return BASE_CHARS[name];
}

function shouldSendKey(name: KeyName, char: string | undefined): boolean {
  return char !== undefined || ACTION_KEYS.has(name);
}

type KeyState = {
  name: KeyName;
  index: number;
  wavePhase: number;
  press: number;
  hover: number;
  flash: number;
  held: boolean;
  touched: boolean;
  hovered: boolean;
  sticky: boolean;
  pressedUntil: number;
};

type KeyShaderUniforms = {
  uKeyState: { value: THREE.Vector4[] };
  uKeyColorLow: { value: THREE.Color };
  uKeyColorHigh: { value: THREE.Color };
  uKeyTime: { value: number };
  uKeyPowered: { value: number };
};

type LaptopModelProps = ThreeElements["group"] & {
  powered: boolean;
  keyHue?: number;
  isMobile?: boolean;
  onPowerToggle: () => void;
};

type LaptopGLTF = {
  nodes: Record<string, THREE.Mesh>;
  materials: Record<string, THREE.MeshStandardMaterial>;
};

const scratchColor = new THREE.Color();

function createGlowTexture() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    return null;
  }
  const gradient = context.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.07,
    size / 2,
    size / 2,
    size / 2,
  );
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.32, "rgba(255,255,255,0.72)");
  gradient.addColorStop(0.68, "rgba(255,255,255,0.20)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Cache the generated legend mask across route transitions so the flood-fill
// runs at most once per page session.
let cachedLegendMask: {
  source: unknown;
  maxDim: number;
  texture: THREE.CanvasTexture;
} | null = null;

// The baked key atlas paints dark legends on near-white keycaps, so feeding it
// straight to `emissiveMap` lights up the whole keycap. To backlight only the
// characters, flood-fill the atlas background inward from its border: any dark
// pixel the fill can reach is background (or a face unwrapped outside the key
// top), and whatever it cannot reach is a legend stroke.
function getLegendMask(map: THREE.Texture | null, maxDim: number) {
  const image = map?.image as
    | (CanvasImageSource & { width: number; height: number })
    | undefined;
  if (!image || !image.width || !image.height) {
    return null;
  }
  if (
    cachedLegendMask &&
    cachedLegendMask.source === image &&
    cachedLegendMask.maxDim === maxDim
  ) {
    return cachedLegendMask.texture;
  }

  const scale = Math.min(1, maxDim / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    return null;
  }
  context.drawImage(image, 0, 0, width, height);
  const imageData = context.getImageData(0, 0, width, height);
  const pixels = imageData.data;

  const count = width * height;
  // 0 = bright keycap body, 1 = unvisited dark pixel, 2 = reached background
  const state = new Uint8Array(count);
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    // Fast integer luma approximation matching 0.2126R + 0.7152G + 0.0722B < 127.5
    if (pixels[p] * 54 + pixels[p + 1] * 183 + pixels[p + 2] * 18 < 32640) {
      state[i] = 1;
    }
  }

  const queue = new Int32Array(count);
  let head = 0;
  let tail = 0;
  const lastRowOffset = (height - 1) * width;
  const lastCol = width - 1;

  for (let x = 0; x < width; x++) {
    if (state[x] === 1) {
      state[x] = 2;
      queue[tail++] = x;
    }
    const bottom = lastRowOffset + x;
    if (state[bottom] === 1) {
      state[bottom] = 2;
      queue[tail++] = bottom;
    }
  }
  for (let y = 1; y < height - 1; y++) {
    const left = y * width;
    if (state[left] === 1) {
      state[left] = 2;
      queue[tail++] = left;
    }
    const right = left + lastCol;
    if (state[right] === 1) {
      state[right] = 2;
      queue[tail++] = right;
    }
  }

  while (head < tail) {
    const index = queue[head++];
    const left = index - 1;
    if (index % width !== 0 && state[left] === 1) {
      state[left] = 2;
      queue[tail++] = left;
    }
    const right = index + 1;
    if (right % width !== 0 && state[right] === 1) {
      state[right] = 2;
      queue[tail++] = right;
    }
    const up = index - width;
    if (up >= 0 && state[up] === 1) {
      state[up] = 2;
      queue[tail++] = up;
    }
    const down = index + width;
    if (down < count && state[down] === 1) {
      state[down] = 2;
      queue[tail++] = down;
    }
  }

  for (let i = 0, p = 0; i < count; i++, p += 4) {
    const on = state[i] === 1 ? 255 : 0;
    pixels[p] = on;
    pixels[p + 1] = on;
    pixels[p + 2] = on;
    pixels[p + 3] = 255;
  }
  context.putImageData(imageData, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = map?.flipY ?? false;
  texture.wrapS = map?.wrapS ?? THREE.ClampToEdgeWrapping;
  texture.wrapT = map?.wrapT ?? THREE.ClampToEdgeWrapping;
  texture.anisotropy = map?.anisotropy ?? 1;
  texture.needsUpdate = true;

  cachedLegendMask?.texture.dispose();
  cachedLegendMask = { source: image, maxDim, texture };
  return texture;
}

function LaptopG14Model({
  powered,
  keyHue = 0.51,
  isMobile = false,
  onPowerToggle,
  ...props
}: LaptopModelProps) {
  const { nodes, materials } = useGLTF(MODEL_URL) as unknown as LaptopGLTF;

  const glowTexture = useMemo(createGlowTexture, []);
  const planeGeometry = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const keyMaterial = materials["Keys_BAKED.002"];
  const legendMask = useMemo(
    () => getLegendMask(keyMaterial?.map ?? null, isMobile ? 512 : 1024),
    [keyMaterial, isMobile],
  );

  // Merge all 82 keycap geometries into a single BufferGeometry + single
  // custom MeshLambertMaterial so the whole keyboard draws in 1 draw call.
  const keyboard = useMemo(() => {
    const base = materials["Keys_BAKED.002"];
    if (!base) return null;

    const entries: {
      name: KeyName;
      geometry: THREE.BufferGeometry;
      px: number;
      py: number;
      pz: number;
      wavePhase: number;
    }[] = [];

    let totalVerts = 0;
    let totalIndices = 0;

    for (const name of KEY_NAMES) {
      const node = nodes[`Key_${name}`];
      if (!node) continue;
      const geom = node.geometry as THREE.BufferGeometry;
      const posAttr = geom.getAttribute("position");
      const idxAttr = geom.getIndex();
      if (!posAttr || !idxAttr) continue;

      const { x, y, z } = node.position;
      entries.push({
        name,
        geometry: geom,
        px: x,
        py: y,
        pz: z,
        wavePhase: ((x + 1.35) / 2.7) * 0.58 + ((y + 0.27) / 1.16) * 0.24,
      });
      totalVerts += posAttr.count;
      totalIndices += idxAttr.count;
    }

    if (entries.length === 0) return null;

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);
    const keyIndices = new Float32Array(totalVerts);
    const indices =
      totalVerts > 65535
        ? new Uint32Array(totalIndices)
        : new Uint16Array(totalIndices);
    const faceToKey = new Uint8Array(Math.floor(totalIndices / 3));

    const keys: KeyState[] = [];
    const uniformState: THREE.Vector4[] = Array.from(
      { length: MAX_KEY_SLOTS },
      () => new THREE.Vector4(0, 0, 1.35, 0),
    );

    let vertOffset = 0;
    let indexOffset = 0;
    let triOffset = 0;

    for (let k = 0; k < entries.length; k++) {
      const entry = entries[k];
      const posAttr = entry.geometry.getAttribute("position");
      const normAttr = entry.geometry.getAttribute("normal");
      const uvAttr = entry.geometry.getAttribute("uv");
      const idxAttr = entry.geometry.getIndex()!;
      const vCount = posAttr.count;

      for (let v = 0; v < vCount; v++) {
        const dst3 = (vertOffset + v) * 3;
        positions[dst3] = posAttr.getX(v) + entry.px;
        positions[dst3 + 1] = posAttr.getY(v) + entry.py;
        positions[dst3 + 2] = posAttr.getZ(v) + entry.pz;

        if (normAttr) {
          normals[dst3] = normAttr.getX(v);
          normals[dst3 + 1] = normAttr.getY(v);
          normals[dst3 + 2] = normAttr.getZ(v);
        }

        if (uvAttr) {
          const dst2 = (vertOffset + v) * 2;
          uvs[dst2] = uvAttr.getX(v);
          uvs[dst2 + 1] = uvAttr.getY(v);
        }

        keyIndices[vertOffset + v] = k;
      }

      const iCount = idxAttr.count;
      for (let i = 0; i < iCount; i++) {
        indices[indexOffset + i] = idxAttr.getX(i) + vertOffset;
      }

      const tris = Math.floor(iCount / 3);
      faceToKey.fill(k, triOffset, triOffset + tris);

      uniformState[k].set(0, 0, 1.35, entry.wavePhase);
      keys.push({
        name: entry.name,
        index: k,
        wavePhase: entry.wavePhase,
        press: 0,
        hover: 0,
        flash: 0,
        held: false,
        touched: false,
        hovered: false,
        sticky: false,
        pressedUntil: 0,
      });

      vertOffset += vCount;
      indexOffset += iCount;
      triOffset += tris;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    geometry.setAttribute(
      "aKeyIndex",
      new THREE.BufferAttribute(keyIndices, 1),
    );
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    const uniforms: KeyShaderUniforms = {
      uKeyState: { value: uniformState },
      uKeyColorLow: { value: new THREE.Color().setHSL(0.51, 0.95, 0.485) },
      uKeyColorHigh: { value: new THREE.Color().setHSL(0.51, 0.95, 0.555) },
      uKeyTime: { value: 0 },
      uKeyPowered: { value: 1 },
    };

    // Lambert rather than Standard: keycaps are matte near-black plastic and
    // Lambert avoids specular blotches and skips PBR GGX evaluation.
    const material = new THREE.MeshLambertMaterial({
      map: base.map,
      color: new THREE.Color(0.02, 0.045, 0.07),
      emissive: new THREE.Color(1, 1, 1),
      emissiveIntensity: 1,
      emissiveMap: legendMask ?? base.map,
      toneMapped: false,
    });

    material.customProgramCacheKey = () => "g14-merged-keyboard-v1";
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uKeyState = uniforms.uKeyState;
      shader.uniforms.uKeyColorLow = uniforms.uKeyColorLow;
      shader.uniforms.uKeyColorHigh = uniforms.uKeyColorHigh;
      shader.uniforms.uKeyTime = uniforms.uKeyTime;
      shader.uniforms.uKeyPowered = uniforms.uKeyPowered;

      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
attribute float aKeyIndex;
uniform vec4 uKeyState[${MAX_KEY_SLOTS}];
uniform vec3 uKeyColorLow;
uniform vec3 uKeyColorHigh;
uniform float uKeyTime;
uniform float uKeyPowered;
varying vec3 vKeyEmissive;`,
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
vec4 keySt = uKeyState[int(aKeyIndex + 0.5)];
transformed.z -= keySt.x * ${KEY_TRAVEL.toFixed(4)};
float keyWave = 0.5 + 0.5 * sin(uKeyTime * 0.9 + keySt.w * 7.0);
vec3 keyBaseCol = mix(uKeyColorLow, uKeyColorHigh, keyWave);
keyBaseCol = mix(keyBaseCol, vec3(1.0), min(1.0, keySt.y) * 0.8);
vKeyEmissive = keyBaseCol * keySt.z * uKeyPowered;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
varying vec3 vKeyEmissive;`,
        )
        .replace(
          "vec3 totalEmissiveRadiance = emissive;",
          "vec3 totalEmissiveRadiance = vKeyEmissive;",
        );
    };
    material.needsUpdate = true;

    return {
      geometry,
      material,
      keys,
      faceToKey,
      uniforms,
    };
  }, [legendMask, materials, nodes]);

  const powerButton = useMemo(() => {
    const node = nodes.PowerButton;
    const base = materials["Body_BAKED.002"];
    if (!node || !base) {
      return null;
    }
    const geometry = node.geometry as THREE.BufferGeometry;
    geometry.computeBoundingBox();
    const bounds = geometry.boundingBox;
    if (!bounds) {
      return null;
    }

    const material = base.clone() as THREE.MeshStandardMaterial;
    material.envMapIntensity = 0;
    material.toneMapped = false;
    material.emissiveMap = base.map;
    material.emissive = new THREE.Color(0, 0, 0);
    material.emissiveIntensity = 0;
    material.needsUpdate = true;

    const glowMaterial = new THREE.MeshBasicMaterial({
      map: glowTexture,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: 0x000000,
      opacity: 0,
      toneMapped: false,
      side: THREE.DoubleSide,
    });

    const [x, y, z] = node.position.toArray() as [number, number, number];

    return {
      geometry,
      material,
      glowMaterial,
      position: [x, y, z] as [number, number, number],
      baseZ: z,
      glowZ: z + bounds.max.z - 0.0004,
      glowWidth: (bounds.max.x - bounds.min.x) * 1.8,
      glowHeight: (bounds.max.y - bounds.min.y) * 1.8,
      press: 0,
      hover: 0,
      flash: 0,
      hovered: false,
      pressed: false,
      pressedUntil: 0,
    };
  }, [glowTexture, materials, nodes]);

  const powerMesh = useRef<THREE.Mesh>(null);
  const poweredRef = useRef(powered);
  const keyHueTargetRef = useRef(keyHue);
  const keyHueCurrentRef = useRef(keyHue);
  const onPowerToggleRef = useRef(onPowerToggle);
  const hoveredKeyIndexRef = useRef<number>(-1);
  const touchedKeyIndexRef = useRef<number>(-1);

  useEffect(() => {
    keyHueTargetRef.current = keyHue;
  }, [keyHue]);

  const powerPointer = useRef<{ x: number; y: number } | null>(null);
  const stickyShift = useRef(false);
  const stickyCtrl = useRef(false);
  const stickyCaps = useRef(false);

  useEffect(() => {
    poweredRef.current = powered;
    const keys = keyboard?.keys ?? [];
    if (powered) {
      for (const key of keys) {
        key.flash = Math.max(key.flash, 0.18);
      }
      if (powerButton) {
        powerButton.flash = 1;
      }
    } else {
      stickyShift.current = false;
      stickyCtrl.current = false;
      stickyCaps.current = false;
      for (const key of keys) {
        key.sticky = false;
      }
    }
  }, [keyboard, powerButton, powered]);

  useEffect(() => {
    onPowerToggleRef.current = onPowerToggle;
  }, [onPowerToggle]);

  // Physical keyboard: light the matching key on the laptop.
  useEffect(() => {
    const keys = keyboard?.keys;
    if (!keys || keys.length === 0) {
      return;
    }
    const byName = new Map(keys.map((key) => [key.name, key]));

    const releaseAll = () => {
      for (const key of keys) {
        key.held = false;
        key.touched = false;
      }
      touchedKeyIndexRef.current = -1;
      if (powerButton) {
        powerButton.pressed = false;
        powerButton.press = 0;
      }
      powerPointer.current = null;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) {
        return;
      }
      if (event.metaKey || event.altKey || isExternalUiFocused(event.target)) {
        return;
      }
      if (/^F\d+$/.test(event.code)) {
        return;
      }
      const name = CODE_TO_KEY[event.code];
      const key = name ? byName.get(name) : undefined;
      if (!key || !poweredRef.current || !isLaptopTerminalFocused()) {
        return;
      }
      key.held = true;
      key.flash = 1;
      key.pressedUntil = performance.now() + PRESS_HOLD_MS;
      playKeyClick(key.wavePhase - 0.5);
    };

    const onKeyUp = (event: KeyboardEvent) => {
      const name = CODE_TO_KEY[event.code];
      const key = name ? byName.get(name) : undefined;
      if (key) {
        key.held = false;
      }
    };

    const onPointerUp = () => {
      if (touchedKeyIndexRef.current >= 0) {
        const k = keys[touchedKeyIndexRef.current];
        if (k) k.touched = false;
        touchedKeyIndexRef.current = -1;
      }
      if (powerButton) {
        powerButton.pressed = false;
      }
      powerPointer.current = null;
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", releaseAll);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", releaseAll);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [keyboard, powerButton]);

  const setStickyVisuals = (names: KeyName[], on: boolean) => {
    const keys = keyboard?.keys ?? [];
    for (const key of keys) {
      if (names.includes(key.name)) {
        key.sticky = on;
      }
    }
  };

  const consumeSticky = () => {
    if (!stickyShift.current && !stickyCtrl.current) {
      return;
    }
    stickyShift.current = false;
    stickyCtrl.current = false;
    setStickyVisuals(
      ["ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight"],
      false,
    );
  };

  const handleInputKey = (
    name: KeyName,
    shiftPressed: boolean,
    ctrlPressed: boolean,
  ) => {
    if (name === "ShiftLeft" || name === "ShiftRight") {
      stickyShift.current = !stickyShift.current;
      setStickyVisuals(["ShiftLeft", "ShiftRight"], stickyShift.current);
      return;
    }
    if (name === "CapsLock") {
      stickyCaps.current = !stickyCaps.current;
      setStickyVisuals(["CapsLock"], stickyCaps.current);
      return;
    }
    if (name === "ControlLeft" || name === "ControlRight") {
      stickyCtrl.current = !stickyCtrl.current;
      setStickyVisuals(["ControlLeft", "ControlRight"], stickyCtrl.current);
      return;
    }
    if (
      name === "AltLeft" ||
      name === "AltRight" ||
      name === "MetaLeft" ||
      name === "Fn"
    ) {
      return;
    }

    const shift = shiftPressed || stickyShift.current;
    const ctrl = ctrlPressed || stickyCtrl.current;
    const char = charFor(name, shift, stickyCaps.current);
    if (!shouldSendKey(name, char)) {
      return;
    }

    emitLaptopFocus();
    emitLaptopKey({
      key: name,
      char,
      shift,
      caps: stickyCaps.current,
      ctrl,
    });
    consumeSticky();
  };

  useEffect(() => {
    return () => {
      if (keyboard) {
        keyboard.geometry.dispose();
        keyboard.material.dispose();
      }
      if (powerButton) {
        powerButton.material.dispose();
        powerButton.glowMaterial.dispose();
      }
      planeGeometry.dispose();
      glowTexture?.dispose();
      resetPointerCursor();
    };
  }, [glowTexture, keyboard, planeGeometry, powerButton]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const time = clock.elapsedTime;
    const now = performance.now();
    const isOn = poweredRef.current;

    keyHueCurrentRef.current = THREE.MathUtils.damp(
      keyHueCurrentRef.current,
      keyHueTargetRef.current,
      4.5,
      dt,
    );
    const hue =
      (keyHueCurrentRef.current + Math.sin(time * 0.3) * 0.025 + 1) % 1;

    if (keyboard) {
      const { keys, uniforms } = keyboard;
      uniforms.uKeyTime.value = time;
      uniforms.uKeyPowered.value = isOn ? 1 : 0;
      if (isOn) {
        uniforms.uKeyColorLow.value.setHSL(hue, 0.95, 0.485);
        uniforms.uKeyColorHigh.value.setHSL(hue, 0.95, 0.555);
      }

      const states = uniforms.uKeyState.value;
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        const target =
          key.held || key.touched || now < key.pressedUntil ? 1 : 0;
        if (target !== 0 || key.press > 0.0005) {
          key.press = THREE.MathUtils.damp(
            key.press,
            target,
            target > key.press ? 34 : 18,
            dt,
          );
          if (target === 0 && key.press < 0.0005) key.press = 0;
        }
        const hoverTarget = key.hovered ? 1 : 0;
        if (hoverTarget !== 0 || key.hover > 0.0005) {
          key.hover = THREE.MathUtils.damp(key.hover, hoverTarget, 16, dt);
          if (hoverTarget === 0 && key.hover < 0.0005) key.hover = 0;
        }
        if (key.flash > 0) {
          key.flash = Math.max(0, key.flash - dt * 2.8);
        }

        const slot = states[i];
        slot.x = key.press;
        slot.y = key.flash;
        slot.z =
          1.35 +
          key.hover * 0.5 +
          key.press * 1.2 +
          key.flash * 1.6 +
          (key.sticky ? 0.6 : 0);
      }
    }

    if (powerButton) {
      const powerDown = powerButton.pressed || now < powerButton.pressedUntil;
      const target = powerDown || powerButton.hovered ? 1 : 0;
      powerButton.press = THREE.MathUtils.damp(
        powerButton.press,
        powerDown ? 1 : 0,
        powerDown ? 34 : 18,
        dt,
      );
      powerButton.hover = THREE.MathUtils.damp(
        powerButton.hover,
        target,
        16,
        dt,
      );
      powerButton.flash = Math.max(0, powerButton.flash - dt * 3.4);
      if (powerMesh.current) {
        powerMesh.current.position.z =
          powerButton.baseZ - powerButton.press * POWER_TRAVEL;
      }

      if (isOn) {
        scratchColor.setHSL(hue, 0.4, 0.82);
        powerButton.material.emissive.copy(scratchColor);
        powerButton.material.emissiveIntensity =
          0.34 +
          powerButton.hover * 0.22 +
          powerButton.press * 0.35 +
          powerButton.flash * 1.2;
        powerButton.glowMaterial.color.copy(scratchColor);
        powerButton.glowMaterial.opacity =
          0.18 +
          powerButton.hover * 0.16 +
          powerButton.press * 0.2 +
          powerButton.flash * 0.35;
      } else {
        const standby = 0.5 + 0.5 * Math.sin(time * 2.4);
        powerButton.material.emissive.setRGB(1, 0.08, 0.04);
        powerButton.material.emissiveIntensity =
          0.12 + standby * 0.16 + powerButton.flash * 1.1;
        powerButton.glowMaterial.color.setRGB(1, 0.1, 0.05);
        powerButton.glowMaterial.opacity = 0.04 + standby * 0.05;
      }
    }
  });

  const setHoveredKeyIndex = (nextIdx: number) => {
    const prevIdx = hoveredKeyIndexRef.current;
    if (prevIdx === nextIdx || !keyboard) return;
    if (prevIdx >= 0 && keyboard.keys[prevIdx]) {
      keyboard.keys[prevIdx].hovered = false;
    }
    if (nextIdx >= 0 && keyboard.keys[nextIdx]) {
      keyboard.keys[nextIdx].hovered = true;
    }
    if (prevIdx < 0 && nextIdx >= 0) {
      pushPointerCursor();
    } else if (prevIdx >= 0 && nextIdx < 0) {
      popPointerCursor();
    }
    hoveredKeyIndexRef.current = nextIdx;
  };

  const setPowerHovered = (next: boolean) => {
    if (!powerButton || powerButton.hovered === next) return;
    powerButton.hovered = next;
    if (next) pushPointerCursor();
    else popPointerCursor();
  };

  const lidPointer = useRef<{ x: number; y: number } | null>(null);

  return (
    <group {...props} dispose={null}>
      <group rotation={MODEL_ROTATION}>
        <mesh
          name="Body"
          geometry={nodes.Body.geometry}
          material={materials["Body_BAKED.002"]}
        />
        <mesh
          name="Internals"
          geometry={nodes.Internals.geometry}
          material={materials["Internals_BAKED.002"]}
        />
        <mesh
          name="Lid"
          geometry={nodes.Lid.geometry}
          material={materials["Top_Lid.002_BAKED.002"]}
        />
        <mesh
          name="ScreenDisplay"
          geometry={nodes.ScreenDisplay.geometry}
          material={materials["Material.001"]}
          onPointerDown={(event: ThreeEvent<PointerEvent>) => {
            lidPointer.current = {
              x: event.nativeEvent.clientX,
              y: event.nativeEvent.clientY,
            };
          }}
          onPointerUp={(event: ThreeEvent<PointerEvent>) => {
            const start = lidPointer.current;
            lidPointer.current = null;
            if (!start) return;
            const dist = Math.hypot(
              event.nativeEvent.clientX - start.x,
              event.nativeEvent.clientY - start.y,
            );
            if (dist < 6) {
              emitCameraView("screen");
              if (poweredRef.current) emitLaptopFocus(true);
            }
          }}
        />

        {keyboard && (
          <mesh
            name="MergedKeyboard"
            geometry={keyboard.geometry}
            material={keyboard.material}
            onPointerMove={(event: ThreeEvent<PointerEvent>) => {
              event.stopPropagation();
              const faceIdx = event.faceIndex;
              if (faceIdx == null || faceIdx < 0) return;
              setHoveredKeyIndex(keyboard.faceToKey[faceIdx] ?? -1);
            }}
            onPointerOut={(event: ThreeEvent<PointerEvent>) => {
              event.stopPropagation();
              setHoveredKeyIndex(-1);
              if (touchedKeyIndexRef.current >= 0) {
                const k = keyboard.keys[touchedKeyIndexRef.current];
                if (k) k.touched = false;
                touchedKeyIndexRef.current = -1;
              }
            }}
            onPointerDown={(event: ThreeEvent<PointerEvent>) => {
              event.stopPropagation();
              const faceIdx = event.faceIndex;
              if (faceIdx == null || faceIdx < 0) return;
              const keyIdx = keyboard.faceToKey[faceIdx];
              const key = keyboard.keys[keyIdx];
              if (!key) return;
              key.touched = true;
              key.flash = 1;
              key.pressedUntil = performance.now() + PRESS_HOLD_MS;
              touchedKeyIndexRef.current = keyIdx;
              playKeyClick(key.wavePhase - 0.5);
              if (!poweredRef.current) {
                onPowerToggleRef.current();
                return;
              }
              handleInputKey(
                key.name,
                event.nativeEvent.shiftKey,
                event.nativeEvent.ctrlKey || event.nativeEvent.metaKey,
              );
            }}
            onPointerUp={(event: ThreeEvent<PointerEvent>) => {
              event.stopPropagation();
              if (touchedKeyIndexRef.current >= 0) {
                const k = keyboard.keys[touchedKeyIndexRef.current];
                if (k) k.touched = false;
                touchedKeyIndexRef.current = -1;
              }
            }}
          />
        )}

        {powerButton && (
          <>
            <mesh
              ref={powerMesh}
              name="PowerButton"
              geometry={powerButton.geometry}
              material={powerButton.material}
              position={powerButton.position}
              onPointerDown={(event: ThreeEvent<PointerEvent>) => {
                event.stopPropagation();
                powerButton.pressed = true;
                powerButton.flash = 1;
                powerButton.pressedUntil = performance.now() + PRESS_HOLD_MS;
                playKeyClick(-0.4);
                powerPointer.current = {
                  x: event.nativeEvent.clientX,
                  y: event.nativeEvent.clientY,
                };
              }}
              onPointerUp={(event: ThreeEvent<PointerEvent>) => {
                event.stopPropagation();
                powerButton.pressed = false;
                const start = powerPointer.current;
                powerPointer.current = null;
                if (!start) {
                  return;
                }
                const distance = Math.hypot(
                  event.nativeEvent.clientX - start.x,
                  event.nativeEvent.clientY - start.y,
                );
                if (distance < 6) {
                  onPowerToggleRef.current();
                }
              }}
              onPointerOver={(event: ThreeEvent<PointerEvent>) => {
                event.stopPropagation();
                setPowerHovered(true);
              }}
              onPointerOut={(event: ThreeEvent<PointerEvent>) => {
                event.stopPropagation();
                setPowerHovered(false);
                powerButton.pressed = false;
              }}
            />
            <mesh
              geometry={planeGeometry}
              position={[
                powerButton.position[0],
                powerButton.position[1],
                powerButton.glowZ,
              ]}
              scale={[powerButton.glowWidth, powerButton.glowHeight, 1]}
              material={powerButton.glowMaterial}
              raycast={() => {}}
            />
          </>
        )}
      </group>
    </group>
  );
}

export default memo(LaptopG14Model);

useGLTF.preload(MODEL_URL);
