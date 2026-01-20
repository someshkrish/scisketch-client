import React, { useState, useEffect, useRef } from "react";

export function ResizeTooltip({ data, containerRef }){
const ref = useRef(null);
  // setting -100, -100 to hide initially
  const [pos, setPos] = useState({ x: -100, y: -100 });

  useEffect(() => {
    if (!ref.current || !containerRef.current) return;

    const tooltipRect = ref.current.getBoundingClientRect();
    const containerRect = containerRef.current.getBoundingClientRect();
    const viewportWidth = containerRect.width;
    const viewportHeight = containerRect.height;
    const tooltipWidth = tooltipRect.width;
    const tooltipHeight = tooltipRect.height;

    let x = data.x;
    let y = data.y;

    if (x + tooltipWidth + 12 > viewportWidth) {
      x = data.x - tooltipWidth - 12;
    } else {
      x = data.x + 12;
    }

    if (y + tooltipHeight + 12 > viewportHeight) {
      y = data.y - tooltipHeight - 12;
    } else {
      y = data.y + 12;
    }
    setPos({ x, y });
  }, [data]);

  return (
    <div
      ref={ref}
      style={{
        position: "fixed",
        left: pos.x,
        top: pos.y,
        background: "#22332C",
        color: "#F3F7F5",
        padding: "6px 8px",
        borderRadius: 6,
        fontSize: 12,
        fontFamily: "monospace",
        pointerEvents: "none",
        zIndex: 1000
      }}
    >
      <div>W: {data.width} {data.unit}</div>
      <div>H: {data.height} {data.unit}</div>
    </div>
  );
}