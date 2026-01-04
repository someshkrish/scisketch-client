// RulerX.jsx
import React from "react";
import { getRulerInterval } from "./RulerUtils";

export function RulerX({
  stageRef,
  canvasOffsetX,
  canvasWidth,
  show
}) {
  if (!show) return null;

  const stage = stageRef.current;
  if (!stage) return null;

  const scale = stage.scaleX();
  const stageX = stage.x();
  const screenWidth = stage.width();

  const interval = getRulerInterval(scale);

const worldStart =
  Math.floor(
    ((-stageX / scale) - canvasOffsetX) / interval
  ) * interval;

  console.log("scale: ", scale, "StageX: ", stageX, "stageWidth: ", screenWidth, "interval: ", interval, "worldStart: ", worldStart, "canvasOffsetX: ", canvasOffsetX);
  const ticks = [];

  for (let w = worldStart; ; w += interval) {
    const x = (w + canvasOffsetX) * scale + stageX;
    if (x < 0) continue;
    if (x > screenWidth) break;

    ticks.push(
      <div
        key={`tick-${w}`}
        style={{
          position: "absolute",
          left: x,
          top: 0,
          height: 24,
          width: 1,
          background: "#cfcfcf"
        }}
      />
    );

    ticks.push(
      <div
        key={`label-${w}`}
        style={{
          position: "absolute",
          left: x + 4,
          top: 10,
          fontSize: 10,
          color: "#666",
          whiteSpace: "nowrap"
        }}
      >
        {Math.round(w)}
      </div>
    );
  }

  return (
    <div
      className="absolute top-0 left-0 right-0 h-6 bg-white border-b border-gray-300 z-40"
    >
      {ticks}
    </div>
  );
}