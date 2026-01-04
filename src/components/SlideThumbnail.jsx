import React from "react";
import { Stage, Layer, Rect, Circle, Text, Transformer, Image as KonvaImage, Arrow as KonvaArrow} from "react-konva";
import useImage from "use-image";

const CanvasImage = ({ shape }) => {
  const [img] = useImage(shape.url, "anonymous");
  return (
    <KonvaImage
        key={shape.id}
      {...shape}
      image={img}
    />
  );
};


const THUMB_WIDTH = 140;
const THUMB_HEIGHT = 90;

// Page constants (same as editor)
const PAGE_WIDTH = 1000;
const PAGE_HEIGHT = 700;
const PAGE_X = 1900;
const PAGE_Y = 1250;

// Visual-only scale
const SCALE = 1.4;

/* -------- Utility: scale points -------- */
function scalePoints(points = [], factor) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

  for (let i = 0; i < points.length; i += 2) {
    minX = Math.min(minX, points[i]);
    minY = Math.min(minY, points[i + 1]);
    maxX = Math.max(maxX, points[i]);
    maxY = Math.max(maxY, points[i + 1]);
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  return points.map((v, i) =>
    i % 2 === 0
      ? cx + (v - cx) * factor
      : cy + (v - cy) * factor
  );
}

export default function SlideThumbnail({ slide }) {
  const layer = slide?.figure?.layers?.[0];
  const shapes = layer?.shapes ?? [];

  if (!shapes.length) {
    return (
      <div className="w-[140px] h-[90px] flex items-center justify-center text-xs text-gray-400 border rounded">
        Empty
      </div>
    );
  }

  const baseScale = Math.min(
    THUMB_WIDTH / PAGE_WIDTH,
    THUMB_HEIGHT / PAGE_HEIGHT
  );

  const scale = baseScale;

  const offsetX = (THUMB_WIDTH - PAGE_WIDTH * scale) / 2;
  const offsetY = (THUMB_HEIGHT - PAGE_HEIGHT * scale) / 2;

  return (
    <Stage width={THUMB_WIDTH} height={THUMB_HEIGHT} listening={false}>
      <Layer
        scaleX={scale}
        scaleY={scale}
        x={offsetX - PAGE_X * scale}
        y={offsetY - PAGE_Y * scale}
        clipFunc={(ctx) => {
          ctx.rect(PAGE_X, PAGE_Y, PAGE_WIDTH, PAGE_HEIGHT);
        }}
      >
        {/* Page */}
        <Rect
          x={PAGE_X}
          y={PAGE_Y}
          width={PAGE_WIDTH}
          height={PAGE_HEIGHT}
          fill="#ffffff"
        />

        {/* Shapes (from THIS slide only) */}
        {shapes.map((shape) => {
          switch (shape.type) {
            case "rect": {
              const w = shape.width * SCALE;
              const h = shape.height * SCALE;
              return (
                <Rect
                  key={shape.id}
                  {...shape}
                  x={shape.x - (w - shape.width) / 2}
                  y={shape.y - (h - shape.height) / 2}
                  width={w}
                  height={h}
                />
              );
            }

            case "circle":
              return (
                <Circle
                  key={shape.id}
                  {...shape}
                  radius={shape.radius * SCALE}
                />
              );

            case "text":
              return (
                <Text
                  key={shape.id}
                  {...shape}
                  fontSize={(shape.fontSize ?? 16) * SCALE}
                />
              );

            case "line":
            case "arrow":
              return (
                <KonvaArrow
                  key={shape.id}
                  {...shape}
                  points={scalePoints(shape.points, SCALE)}
                />
              );
          case "image":
            case "img":
                return <CanvasImage shape={shape} />;

            default:
              return null;
          }
        })}
      </Layer>
    </Stage>
  );
}