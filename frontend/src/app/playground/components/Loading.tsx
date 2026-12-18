"use client";

import { useProgress } from "@react-three/drei";

function getLoadingStage(progress: number) {
  if (progress < 25) return "mounting meshes";
  if (progress < 55) return "loading textures";
  if (progress < 85) return "warming shaders";
  return "booting terminal";
}

// Rendered as a DOM overlay outside <Canvas>, not with drei's <Html>, to avoid
// React 19 synchronous unmount errors inside Suspense boundaries.
function Loading() {
  const { active, progress } = useProgress();

  if (!active) return null;

  const pct = Math.min(100, Math.max(0, Math.round(progress)));

  return (
    <div className="scene-loader" role="status" aria-live="polite">
      <div className="scene-loader__card">
        <div className="scene-loader__cmd">$ mount ~/playground --webgl</div>
        <div className="scene-loader__track">
          <div className="scene-loader__fill" style={{ width: `${pct}%` }} />
        </div>
        <div className="scene-loader__meta">
          <span>{getLoadingStage(pct)}…</span>
          <span>{pct}%</span>
        </div>
      </div>
    </div>
  );
}

export default Loading;
