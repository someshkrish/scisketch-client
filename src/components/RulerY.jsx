// RulerY.jsx
import React from "react";
import { getRulerInterval } from "./RulerUtils";

export function RulerY({
  stageRef,
  canvasOffsetY,
  canvasHeight,
  show
}) {
  if (!show) return null;

  const stage = stageRef.current;
  if (!stage) return null;

  const scale = stage.scaleY();
  const stageY = stage.y();
  const screenHeight = stage.height();

  const interval = getRulerInterval(scale);

  const worldStart =
    Math.floor((-stageY / scale - canvasOffsetY) / interval) * interval;

  const ticks = [];

  for (let w = worldStart; ; w += interval) {
    const y = (w + canvasOffsetY) * scale + stageY;
    if (y < 0) continue;
    if (y > screenHeight) break;

    ticks.push(
      <div
        key={`tick-${w}`}
        style={{
          position: "absolute",
          top: y,
          left: 0,
          width: 24,
          height: 1,
          background: "#cfcfcf"
        }}
      />
    );

    ticks.push(
      <div
        key={`label-${w}`}
        style={{
          position: "absolute",
          top: y + 2,
          left: 4,
          fontSize: 10,
          color: "#666"
        }}
      >
        {Math.round(w)}
      </div>
    );
  }

  return (
    <div
      className="absolute top-0 left-0 bottom-0 w-6 bg-white border-r border-gray-300 z-40"
    >
      {ticks}
    </div>
  );
}