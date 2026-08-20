import React from "react";
import { Circle, Rect, Text, TextPath, Line, Group, Image as KonvaImage, Arrow as KonvaArrow, RegularPolygon, Star, Wedge, Ring, Arc, Path } from "react-konva";
import useImage from "use-image";
import Konva from "konva";
import { shapes as shapeColors } from '@/theme/colors';
import { overrideSVGColorsToDataUrl } from './svgColors';

// ============================================================================
// SHARED GRADIENT UTILITIES
// ============================================================================

export const GradientUtils = {
  // Check if fill is a gradient object
  isGradient: (fill) => {
    return fill && typeof fill === 'object' && fill.type === 'linear-gradient';
  },

  // Get gradient for SVG (returns gradient definition and fill URL)
  getSVGGradient: (shape) => {
    if (!GradientUtils.isGradient(shape.fill)) return null;

    const gradientId = `gradient-${shape.id}`;
    const { startPoint = [0, 0], endPoint = [0, 100], colorStops = [] } = shape.fill;

    const gradientDef = {
      id: gradientId,
      x1: `${startPoint[0]}%`,
      y1: `${startPoint[1]}%`,
      x2: `${endPoint[0]}%`,
      y2: `${endPoint[1]}%`,
      stops: []
    };

    // Parse colorStops format: [offset, color, offset, color, ...]
    for (let i = 0; i < colorStops.length; i += 2) {
      if (i + 1 < colorStops.length) {
        gradientDef.stops.push({
          offset: `${colorStops[i] * 100}%`,
          color: colorStops[i + 1]
        });
      }
    }

    return {
      def: gradientDef,
      fillValue: `url(#${gradientId})`
    };
  },

  // Get gradient props for Konva
  getKonvaGradientProps: (shape) => {
    // Accept explicit fillConfig if present (be permissive - don't require url(...) fill string)
    if (shape.fillConfig && typeof shape.fillConfig === 'object') {
      const cfg = shape.fillConfig;
      const isCircle = shape.type === 'circle' || shape.type === 'ellipse';
      const radius = shape.radius || (shape.width ? shape.width / 2 : 50);
      const extentW = shape.width || (radius * 2);
      const extentH = shape.height || (radius * 2);
      const extent = Math.max(extentW, extentH);
      const angleRad = ((cfg.angle || 90) * Math.PI) / 180;

      // Build Konva color stops array: [offset0, color0, offset1, color1, ...]
      const stops = [];
      // Accept multiple stop formats
      if (Array.isArray(cfg.stops) && cfg.stops.length) {
        // stops might be an array of objects or a flat number/color array
        if (typeof cfg.stops[0] === 'object') {
          cfg.stops.forEach(s => {
            if (s && s.offset !== undefined && s.color) {
              stops.push(s.offset);
              stops.push(s.color);
            }
          });
        } else {
          // assume flat [offset,color, offset,color...]
          cfg.stops.forEach(item => stops.push(item));
        }
      } else if (Array.isArray(cfg.colorStops) && cfg.colorStops.length) {
        cfg.colorStops.forEach(s => {
          if (s && s.offset !== undefined && s.color) {
            stops.push(s.offset);
            stops.push(s.color);
          }
        });
      }
      // fallback if no stops found
      if (stops.length === 0) {
        stops.push(0, "#ffffff", 1, "#000000");
      }

      // Center point: only rect/rectangle draws from a top-left origin — circles and every
      // other shape type (star, diamond, bio* primitives, etc.) draw centered at local (0,0).
      // Treating all of them as rect-origin (as this used to) puts a radial gradient's center
      // outside the shape's visible bounds, so most of the shape falls in the outer stop.
      const isTopLeftOrigin = shape.type === 'rect' || shape.type === 'rectangle';
      const originX = isTopLeftOrigin ? extentW / 2 : 0;
      const originY = isTopLeftOrigin ? extentH / 2 : 0;

      if ((cfg.type || '').toLowerCase() === 'radial') {
        const gradRadius = isCircle ? radius : extent / 2;
        return {
          fill: undefined,
          fillPriority: 'radial-gradient',
          fillRadialGradientStartPoint: { x: originX, y: originY },
          fillRadialGradientStartRadius: 0,
          fillRadialGradientEndPoint: { x: originX, y: originY },
          fillRadialGradientEndRadius: gradRadius,
          fillRadialGradientColorStops: stops
        };
      } else {
        const l = extent;
        const dx = Math.cos(angleRad) * l;
        const dy = Math.sin(angleRad) * l;

        return {
          fill: undefined,
          fillPriority: 'linear-gradient',
          fillLinearGradientStartPoint: { x: originX - dx / 2, y: originY - dy / 2 },
          fillLinearGradientEndPoint: { x: originX + dx / 2, y: originY + dy / 2 },
          fillLinearGradientColorStops: stops
        };
      }
    }

    if (!GradientUtils.isGradient(shape.fill)) {
      // fill === null is a deliberate "no fill" (e.g. an open pen-drawn path,
      // Phase 8b) -- distinct from undefined/unset, which still falls back to
      // fallbackFill so every other shape type keeps its existing default.
      if (shape.fill === null) return { fill: undefined };
      return {
        fill: typeof shape.fill === 'string' ? shape.fill : shapeColors.fallbackFill
      };
    }

    const radius = shape.radius || (shape.width ? shape.width / 2 : 50);

    return {
      fillLinearGradientStartPoint: { x: 0, y: -radius },
      fillLinearGradientEndPoint: { x: 0, y: radius },
      fillLinearGradientColorStops: shape.fill.colorStops || []
    };
  }
};

// ============================================================================
// SHARED SHAPE UTILITIES
// ============================================================================

export const getNodeBox = (node, shape) => {
  if (shape.type === 'text') {
    return {
      width: node.width(),
      height: node.height()
    };
  }

  return {
    width: shape.width || 0,
    height: shape.height || 0
  };
};

// ============================================================================
// SVG SHAPE CONFIGURATION
// ============================================================================

export const SVGShapeRenderer = {
  getTransform: (shape) => {
    const parts = [];

    // Compute center point based on shape type
    let cx, cy;
    if (shape.type === 'circle') {
      cx = shape.x;
      cy = shape.y;
    } else if (['rect', 'rectangle', 'image', 'img'].includes(shape.type)) {
      // Konva rotates Rect/Image around their origin (x, y), not their center.
      // The Transformer adjusts x,y during rotation so the visual effect is
      // center-based, but the stored transform still pivots at (x, y).
      cx = shape.x;
      cy = shape.y;
    } else if (shape.type === 'text') {
      cx = shape.x;
      cy = shape.y;
    } else if (shape.type === 'arrow' || shape.type === 'line') {
      const pts = shape.points || [0, 0, 100, 100];
      const startX = pts[0];
      const startY = pts[1];
      const endX = pts[pts.length - 2];
      const endY = pts[pts.length - 1];
      const midX = (startX + endX) / 2;
      const midY = (startY + endY) / 2;

      cx = (shape.x || 0) + midX;
      cy = (shape.y || 0) + midY;
    }

    if (shape.rotation && cx !== undefined && cy !== undefined) {
      parts.push(`rotate(${shape.rotation} ${cx} ${cy})`);
    }

    if ((shape.scaleX && shape.scaleX !== 1) || (shape.scaleY && shape.scaleY !== 1)) {
      const sx = shape.scaleX || 1;
      const sy = shape.scaleY || 1;

      if (cx !== undefined && cy !== undefined) {
        parts.push(`translate(${cx} ${cy}) scale(${sx} ${sy}) translate(${-cx} ${-cy})`);
      }
    }

    return parts.length > 0 ? parts.join(' ') : undefined;
  },

  render: (shape) => {
    const gradient = GradientUtils.getSVGGradient(shape);
    const fillValue = gradient
      ? gradient.fillValue
      : (typeof shape.fill === 'string' ? shape.fill : 'transparent');

    const commonProps = {
      // key: shape.id,
      fill: fillValue,
      stroke: shape.stroke || 'transparent',
      strokeWidth: shape.strokeWidth || 1,
      opacity: shape.opacity ?? 1,
    };

    const transform = SVGShapeRenderer.getTransform(shape);

    switch (shape.type) {
      case 'rectangle':
      case 'rect':
        return (
          <rect
            {...commonProps}
            key={shape.id}
            x={shape.x}
            y={shape.y}
            width={shape.width}
            height={shape.height}
            rx={shape.cornerRadius || shape.rx || 0}
            transform={transform}
          />
        );

      case 'circle':
        return (
          <circle
            {...commonProps}
            key={shape.id}
            cx={shape.x}
            cy={shape.y}
            r={shape.radius || shape.r}
            transform={transform}
          />
        );

      case 'ellipse':
        return (
          <ellipse
            {...commonProps}
            key={shape.id}
            cx={shape.cx || shape.x}
            cy={shape.cy || shape.y}
            rx={shape.rx}
            ry={shape.ry}
            transform={transform}
          />
        );

      case 'line':
        return (
          <line
            {...commonProps}
            key={shape.id}
            x1={shape.x1}
            y1={shape.y1}
            x2={shape.x2}
            y2={shape.y2}
            transform={transform}
          />
        );

      case 'arrow': {
        if (!shape.points || shape.points.length < 4) return null;
        const [x1, y1, x2, y2] = shape.points;
        const markerId = `arrow-${shape.id}`;
        return (
          <line
            {...commonProps}
            key={shape.id}
            x1={x1 + shape.x}
            y1={y1 + shape.y}
            x2={x2 + shape.x}
            y2={y2 + shape.y}
            transform={transform}
            markerEnd={`url(#${markerId})`}
            stroke={shape.stroke}
            strokeWidth={shape.strokeWidth}
            opacity={shape.opacity ?? 1}
          />
        );
      }

      case 'freehand': {
        if (!shape.points || shape.points.length < 4) return null;
        const pts = shape.points;
        const pointsStr = [];
        for (let i = 0; i < pts.length - 1; i += 2) {
          pointsStr.push(`${pts[i] + (shape.x || 0)},${pts[i + 1] + (shape.y || 0)}`);
        }
        return (
          <polyline
            key={shape.id}
            points={pointsStr.join(' ')}
            fill="none"
            stroke={shape.stroke || '#232323'}
            strokeWidth={shape.strokeWidth || 2}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={shape.opacity ?? 1}
            transform={transform}
          />
        );
      }

      case 'path':
        return (
          <path
            {...commonProps}
            key={shape.id}
            d={shape.d}
            transform={transform}
          />
        );

      case 'text': {
        const textValue = typeof shape.text === 'string' ? shape.text : '';
        const fontSize = Number.isFinite(Number(shape.fontSize)) ? Number(shape.fontSize) : 16;
        const explicitWidth = shape.width && shape.width > 0 ? Number(shape.width) : 200;

        if (shape.curve && shape.curve !== "None" && shape.curveAmount !== 0) {
          // Curved text is difficult to export precisely to pure simple SVG without using a full path renderer,
          // but we can at least map the baseline for the exact transform.
          return (
            <text
              {...commonProps}
              key={shape.id}
              x={shape.x}
              y={shape.y + fontSize * 0.81}
              fontSize={fontSize}
              fontFamily={shape.fontFamily || 'Arial'}
              fontWeight={shape.fontStyle === 'bold' ? 'bold' : 'normal'}
              fontStyle={shape.fontStyle === 'italic' ? 'italic' : 'normal'}
              textAnchor="start"
              transform={transform}
              stroke="none"
            >
              {textValue}
            </text>
          );
        }

        const hasBg = shape.bgFill && shape.bgFill !== "transparent";

        return (
          <g key={shape.id} transform={transform}>
            {hasBg && (
              <rect
                x={shape.x}
                y={shape.y}
                width={explicitWidth}
                height={fontSize * 1.5}
                fill={shape.bgFill}
                rx={shape.bgCornerRadius || 0}
                stroke={shape.bgStroke !== "transparent" ? shape.bgStroke : "none"}
                strokeWidth={shape.bgStrokeWidth || 0}
              />
            )}
            <text
              {...commonProps}
              x={shape.x}
              y={shape.y + fontSize * 0.81}
              fontSize={fontSize}
              fontFamily={shape.fontFamily || 'Arial'}
              fontWeight={shape.fontStyle === 'bold' ? 'bold' : 'normal'}
              fontStyle={shape.fontStyle === 'italic' ? 'italic' : 'normal'}
              textAnchor="start"
              stroke="none"
            >
              {textValue}
            </text>
          </g>
        );
      }

      case 'image':
      case 'img': {
        return (
          <image
            key={shape.id}
            href={shape.url}
            x={shape.x}
            y={shape.y}
            width={shape.width}
            height={shape.height}
            opacity={shape.opacity ?? 1}
            transform={transform}
            preserveAspectRatio="none"
          />
        );
      }

      default:
        return null;
    }
  }
};

// ============================================================================
// CUSTOM KONVA FILTERS
// ============================================================================

/**
 * Inner Shadow filter using canvas compositing.
 * Reads attrs: innerShadowColor, innerShadowBlur, innerShadowOffsetX, innerShadowOffsetY, innerShadowOpacity
 */
const InnerShadowFilter = function (imageData) {
  const width = imageData.width;
  const height = imageData.height;
  const data = imageData.data;

  const shadowColor = this.getAttr('innerShadowColor') || '#000000';
  const blur = Math.max(1, this.getAttr('innerShadowBlur') || 10);
  const offsetX = this.getAttr('innerShadowOffsetX') || 0;
  const offsetY = this.getAttr('innerShadowOffsetY') || 0;
  const opacity = this.getAttr('innerShadowOpacity') || 0.5;

  const hex = shadowColor.replace('#', '');
  const r = parseInt(hex.substr(0, 2), 16) || 0;
  const g = parseInt(hex.substr(2, 2), 16) || 0;
  const b = parseInt(hex.substr(4, 2), 16) || 0;

  // Draw current image to an offscreen canvas
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = width;
  srcCanvas.height = height;
  const srcCtx = srcCanvas.getContext('2d');
  srcCtx.putImageData(imageData, 0, 0);

  // Overlay canvas: draw shadow inward using source-atop compositing
  const overlayCanvas = document.createElement('canvas');
  overlayCanvas.width = width;
  overlayCanvas.height = height;
  const overlayCtx = overlayCanvas.getContext('2d');

  // Draw original so it acts as a clip mask via source-atop
  overlayCtx.drawImage(srcCanvas, 0, 0);
  overlayCtx.globalCompositeOperation = 'source-atop';
  overlayCtx.fillStyle = `rgba(${r},${g},${b},1)`;
  overlayCtx.shadowColor = `rgba(${r},${g},${b},${opacity})`;
  overlayCtx.shadowBlur = blur;
  // Draw 4 rectangles around the outside; their shadows bleed inward
  const pad = blur * 2 + Math.abs(offsetX) + Math.abs(offsetY) + 10;
  overlayCtx.shadowOffsetX = offsetX;
  overlayCtx.shadowOffsetY = offsetY;
  overlayCtx.fillRect(-pad, -pad, width + pad * 2, pad);            // top
  overlayCtx.fillRect(-pad, height, width + pad * 2, pad);          // bottom
  overlayCtx.fillRect(-pad, -pad, pad, height + pad * 2);           // left
  overlayCtx.fillRect(width, -pad, pad, height + pad * 2);          // right

  // Composite overlay on top of original
  const resultCanvas = document.createElement('canvas');
  resultCanvas.width = width;
  resultCanvas.height = height;
  const resultCtx = resultCanvas.getContext('2d');
  resultCtx.drawImage(srcCanvas, 0, 0);
  resultCtx.drawImage(overlayCanvas, 0, 0);

  const resultData = resultCtx.getImageData(0, 0, width, height);
  for (let i = 0; i < data.length; i++) {
    data[i] = resultData.data[i];
  }
};

// ============================================================================
// KONVA SHAPE COMPONENTS
// ============================================================================

const hexToRgb = (hex) => {
  const shorthandRegex = /^#?([a-f\d])([a-f\d])([a-f\d])$/i;
  const fullHex = hex.replace(shorthandRegex, (m, r, g, b) => r + r + g + g + b + b);
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(fullHex);
  return result ? {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16)
  } : null;
};

const TintFilter = function (imageData) {
  const colorOverlay = this.getAttr('colorOverlay');
  if (!colorOverlay) return;
  const rgb = hexToRgb(colorOverlay);
  if (!rgb) return;

  const data = imageData.data;
  const len = data.length;
  for (let i = 0; i < len; i += 4) {
    if (data[i + 3] > 0) {
      data[i] = Math.round((data[i] * rgb.r) / 255);
      data[i + 1] = Math.round((data[i + 1] * rgb.g) / 255);
      data[i + 2] = Math.round((data[i + 2] * rgb.b) / 255);
    }
  }
};

// ============================================================================
// CACHEABLE RECT & CIRCLE COMPONENTS (for shadows + gradients + stroke position)
// ============================================================================

const KonvaRectComponent = ({ shape, commonProps }) => {
  const rectRef = React.useRef();
  let rProps = { ...commonProps };

  if (shape.strokePosition === "inside" && shape.strokeWidth) {
    rProps.width = Math.max(1, (rProps.width || shape.width || 0) - shape.strokeWidth);
    rProps.height = Math.max(1, (rProps.height || shape.height || 0) - shape.strokeWidth);
    rProps.offsetX = -(shape.strokeWidth / 2);
    rProps.offsetY = -(shape.strokeWidth / 2);
  } else if (shape.strokePosition === "outside" && shape.strokeWidth) {
    rProps.width = (rProps.width || shape.width || 0) + shape.strokeWidth;
    rProps.height = (rProps.height || shape.height || 0) + shape.strokeWidth;
    rProps.offsetX = (shape.strokeWidth / 2);
    rProps.offsetY = (shape.strokeWidth / 2);
  }

  const fillProps = GradientUtils.getKonvaGradientProps(shape);
  const hasShadow = shape.dropShadow?.enabled;
  const hasInnerShadow = shape.innerShadow?.enabled;
  const hasGlow = shape.glowEffect?.enabled;
  const needsCache = hasShadow || hasInnerShadow || hasGlow;

  React.useEffect(() => {
    const node = rectRef.current;
    if (!node) return;
    if (needsCache) {
      const ds = shape.dropShadow || {};
      const is = shape.innerShadow || {};
      const glow = shape.glowEffect || {};
      const pad = Math.max(
        Math.abs(ds.x || 0), Math.abs(ds.y || 0), Math.abs(is.x || 0), Math.abs(is.y || 0)
      ) + Math.max(ds.blur || 0, is.blur || 0, glow.blur || 0) + 20;
      node.cache({ pixelRatio: 2, padding: pad });
      const filters = [];
      if (hasInnerShadow) filters.push(InnerShadowFilter);
      node.filters(filters.length ? filters : null);
    } else {
      node.clearCache();
      node.filters(null);
    }
  }, [
    needsCache, hasShadow, hasInnerShadow, hasGlow,
    shape.dropShadow?.enabled, shape.dropShadow?.x, shape.dropShadow?.y, shape.dropShadow?.blur, shape.dropShadow?.color, shape.dropShadow?.opacity,
    shape.innerShadow?.enabled, shape.innerShadow?.x, shape.innerShadow?.y, shape.innerShadow?.blur, shape.innerShadow?.color, shape.innerShadow?.opacity,
    shape.glowEffect?.enabled, shape.glowEffect?.blur, shape.glowEffect?.color, shape.glowEffect?.opacity,
    shape.width, shape.height, shape.fill, shape.stroke, shape.strokeWidth, shape.cornerRadius, shape.opacity
  ]);

  return (
    <Rect
      {...rProps}
      ref={rectRef}
      key={shape.id}
      cornerRadius={shape.cornerRadius || 0}
      {...fillProps}
      innerShadowColor={shape.innerShadow?.color || '#000000'}
      innerShadowBlur={shape.innerShadow?.blur || 0}
      innerShadowOffsetX={shape.innerShadow?.x || 0}
      innerShadowOffsetY={shape.innerShadow?.y || 0}
      innerShadowOpacity={shape.innerShadow?.opacity || 0}
    />
  );
};

const KonvaCircleComponent = ({ shape, commonProps }) => {
  const circleRef = React.useRef();
  const radius = Number(shape.radius);
  if (!Number.isFinite(radius)) return null;

  let rProps = { ...commonProps };
  let rad = radius;
  if (shape.strokePosition === "inside" && shape.strokeWidth) {
    rad = Math.max(1, rad - shape.strokeWidth / 2);
  } else if (shape.strokePosition === "outside" && shape.strokeWidth) {
    rad = rad + shape.strokeWidth / 2;
  }

  const fillProps = GradientUtils.getKonvaGradientProps(shape);
  const hasShadow = shape.dropShadow?.enabled;
  const hasInnerShadow = shape.innerShadow?.enabled;
  const hasGlow = shape.glowEffect?.enabled;
  const needsCache = hasShadow || hasInnerShadow || hasGlow;

  React.useEffect(() => {
    const node = circleRef.current;
    if (!node) return;
    if (needsCache) {
      const ds = shape.dropShadow || {};
      const is = shape.innerShadow || {};
      const glow = shape.glowEffect || {};
      const pad = Math.max(
        Math.abs(ds.x || 0), Math.abs(ds.y || 0), Math.abs(is.x || 0), Math.abs(is.y || 0)
      ) + Math.max(ds.blur || 0, is.blur || 0, glow.blur || 0) + 20;
      node.cache({ pixelRatio: 2, padding: pad });
      const filters = [];
      if (hasInnerShadow) filters.push(InnerShadowFilter);
      node.filters(filters.length ? filters : null);
    } else {
      node.clearCache();
      node.filters(null);
    }
  }, [
    needsCache, hasShadow, hasInnerShadow, hasGlow,
    shape.dropShadow?.enabled, shape.dropShadow?.x, shape.dropShadow?.y, shape.dropShadow?.blur, shape.dropShadow?.color, shape.dropShadow?.opacity,
    shape.innerShadow?.enabled, shape.innerShadow?.x, shape.innerShadow?.y, shape.innerShadow?.blur, shape.innerShadow?.color, shape.innerShadow?.opacity,
    shape.glowEffect?.enabled, shape.glowEffect?.blur, shape.glowEffect?.color, shape.glowEffect?.opacity,
    radius, shape.fill, shape.stroke, shape.strokeWidth, shape.opacity
  ]);

  return (
    <Circle
      {...rProps}
      ref={circleRef}
      key={shape.id}
      radius={rad}
      {...fillProps}
      innerShadowColor={shape.innerShadow?.color || '#000000'}
      innerShadowBlur={shape.innerShadow?.blur || 0}
      innerShadowOffsetX={shape.innerShadow?.x || 0}
      innerShadowOffsetY={shape.innerShadow?.y || 0}
      innerShadowOpacity={shape.innerShadow?.opacity || 0}
    />
  );
};

const KonvaImageComponent = ({ shape, commonProps }) => {
  const [svgDataUrl, setSvgDataUrl] = React.useState(shape.url);

  React.useEffect(() => {
    let active = true;
    const targetSize = { width: shape.width, height: shape.height };
    if (shape.url?.endsWith('.svg') && shape.colorOverrides && Object.keys(shape.colorOverrides).length > 0) {
      if (shape.svgSource) {
         setSvgDataUrl(overrideSVGColorsToDataUrl(shape.svgSource, shape.colorOverrides, undefined, targetSize));
      } else {
         fetch(shape.url)
           .then(r => r.text())
           .then(text => {
             if (active) setSvgDataUrl(overrideSVGColorsToDataUrl(text, shape.colorOverrides, undefined, targetSize));
           })
           .catch(err => console.error("Failed to fetch SVG for overrides", err));
      }
    } else {
      setSvgDataUrl(shape.url);
    }
    return () => { active = false; };
  }, [shape.url, shape.svgSource, shape.colorOverrides, shape.width, shape.height]);

  const [img] = useImage(svgDataUrl, "anonymous");

  // Extract custom image props for filters
  const filters = [];
  // Phase 10d -- Hue and Luminance ride the same Konva.Filters.HSL pass that
  // Saturation already used, so any of the three needs to include it.
  const hasHSL = (shape.saturation !== undefined && shape.saturation !== 100)
    || (shape.hue !== undefined && shape.hue !== 0)
    || (shape.luminance !== undefined && shape.luminance !== 0);
  if (hasHSL) filters.push(Konva.Filters.HSL);

  if (shape.blur !== undefined && shape.blur > 0) filters.push(Konva.Filters.Blur);

  // Phase 10d -- the scientific filter set. Every filter here is a
  // whole-image Konva pass, same mechanism as the existing saturation/blur
  // -- there is no per-region variant, which is deliberate: journal policy
  // draws the line between "enhancement" and "manipulation" at exactly
  // whole-image-only adjustments.
  if (shape.brightness !== undefined && shape.brightness !== 0) filters.push(Konva.Filters.Brighten);
  if (shape.contrast !== undefined && shape.contrast !== 0) filters.push(Konva.Filters.Contrast);
  if (shape.grayscale) filters.push(Konva.Filters.Grayscale);
  if (shape.invert) filters.push(Konva.Filters.Invert);
  if (shape.enhance !== undefined && shape.enhance !== 0) filters.push(Konva.Filters.Enhance);

  // Color overlay applies a custom tint if set
  if (shape.colorOverlay) {
    filters.push(TintFilter);
  }

  const imageRef = React.useRef();

  React.useEffect(() => {
    if (imageRef.current) {
      // Provide explicit padding so large glow drop-shadows aren't clipped by default cache bounds
      imageRef.current.cache({
        pixelRatio: 2,
        padding: (shape.glow || 0) + (shape.blur || 0) + 20
      });
    }
  }, [img, filters.length, shape.saturation, shape.hue, shape.luminance, shape.blur, shape.glow,
      shape.colorOverlay, shape.brightness, shape.contrast, shape.grayscale, shape.invert,
      shape.enhance, shape.width, shape.height]);

  return (
    <KonvaImage
      {...commonProps}
      key={shape.id}
      image={img}
      width={shape.width}
      height={shape.height}
      crop={shape.crop}
      ref={imageRef}
      filters={filters.length > 0 ? filters : undefined}
      saturation={shape.saturation !== undefined ? (shape.saturation - 100) / 100 : 0}
      hue={shape.hue || 0}
      luminance={shape.luminance !== undefined ? shape.luminance / 100 : 0}
      blurRadius={shape.blur || 0}
      brightness={shape.brightness !== undefined ? shape.brightness / 100 : 0}
      contrast={shape.contrast || 0}
      enhance={shape.enhance !== undefined ? shape.enhance / 100 : 0}
      shadowBlur={(shape.glow || 0) * 0.6}
      shadowColor={shape.glow > 0 ? (shape.glowColor || shape.colorOverlay || "white") : undefined}
      shadowOpacity={shape.glow > 0 ? 1 : 0}
      colorOverlay={shape.colorOverlay}
    />
  );
};

// ============================================================================
// TEXT WITH BACKGROUND COMPONENT
// ============================================================================

const KonvaTextWithBg = ({ commonProps, shape, textValue, fontSize, fill, explicitWidth, textShadowConf }) => {
  const textRef = React.useRef();
  const [textSize, setTextSize] = React.useState({ width: explicitWidth || 200, height: fontSize * 1.5 });

  React.useEffect(() => {
    if (textRef.current) {
      const w = textRef.current.width();
      const h = textRef.current.height();
      setTextSize({ width: w, height: h });
    }
  }, [textValue, fontSize, shape.fontFamily, shape.fontStyle, explicitWidth, shape.letterSpacing, shape.lineSpacing]);

  const pad = shape.bgPadding || 0;

  return (
    <Group {...commonProps} key={shape.id}>
      <Rect
        x={-pad}
        y={-pad}
        width={textSize.width + pad * 2}
        height={textSize.height + pad * 2}
        fill={shape.bgFill}
        cornerRadius={shape.bgCornerRadius || 0}
        stroke={shape.bgStroke !== "transparent" ? shape.bgStroke : undefined}
        strokeWidth={shape.bgStrokeWidth || 0}
      />
      <Text
        ref={textRef}
        text={textValue}
        fontFamily={shape.fontFamily || "Arial"}
        fontSize={fontSize}
        fill={fill}
        width={explicitWidth}
        align={shape.align || "left"}
        verticalAlign={shape.vAlign || "top"}
        fontStyle={shape.fontStyle}
        textDecoration={shape.textDecoration}
        letterSpacing={shape.letterSpacing || 0}
        lineHeight={shape.lineSpacing || 1}
        {...textShadowConf}
      />
    </Group>
  );
};

// ============================================================================
// CUSTOM LINE/ARROW COMPONENTS
// ============================================================================

const getAngle = (x1, y1, x2, y2) => {
  return (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
};

const renderEndpoint = (type, x, y, angle, sizeMultiplier, color, strokeWidth, opacity = 1) => {
  const baseSize = 15;
  const size = baseSize * (sizeMultiplier / 100);
  const common = {
    x,
    y,
    rotation: angle,
    fill: type === "filled" || type === "arrow" ? color : (type !== "none" ? "white" : "transparent"),
    stroke: color,
    strokeWidth: strokeWidth,
    opacity: opacity
  };

  switch (type) {
    case "arrow":
    case "filled":
      return (
        <RegularPolygon
          {...common}
          sides={3}
          radius={size}
          rotation={angle + 90} // Point the triangle
          offsetY={-size} // Shift pivot exactly to the top tip so it never detaches
        />
      );
    case "circle":
      return <Circle {...common} radius={size / 1.5} />;
    case "square":
      return <Rect {...common} width={size} height={size} offsetX={size / 2} offsetY={size / 2} />;
    case "diamond":
      return <RegularPolygon {...common} sides={4} radius={size} />;
    case "tee": {
      // Perpendicular bar — inhibition arrowhead
      const halfLen = size * 1.2;
      return (
        <Group x={x} y={y} rotation={angle} opacity={opacity}>
          <Line
            points={[0, -halfLen, 0, halfLen]}
            stroke={color}
            strokeWidth={strokeWidth + 2}
            lineCap="round"
          />
        </Group>
      );
    }
    case "open": {
      // Open V arrowhead — stimulation
      return (
        <Group x={x} y={y} rotation={angle} opacity={opacity}>
          <Line
            points={[-size, -size * 0.7, 0, 0, -size, size * 0.7]}
            stroke={color}
            strokeWidth={strokeWidth}
            lineCap="round"
            lineJoin="round"
          />
        </Group>
      );
    }
    case "halfArrow": {
      // Half-filled arrow
      return (
        <Group x={x} y={y} rotation={angle} opacity={opacity}>
          <Line
            points={[-size * 1.2, -size * 0.7, 0, 0]}
            stroke={color}
            strokeWidth={strokeWidth}
            lineCap="round"
          />
        </Group>
      );
    }
    default:
      return null;
  }
};

const KonvaLineComponent = ({ shape, commonProps }) => {
  const pts = shape.points || [0, 0, 100, 100];
  if (pts.length < 4) return null;

  const startX = pts[0];
  const startY = pts[1];
  const endX = pts[pts.length - 2];
  const endY = pts[pts.length - 1];

  const isCurve = shape.lineType?.toLowerCase() === "curve";
  const isElbow = shape.lineType?.toLowerCase() === "elbow";
  const isWavy = shape.lineType?.toLowerCase() === "wavy";
  const isZigzag = shape.lineType?.toLowerCase() === "zigzag";

  const effect = shape.lineEffect?.toLowerCase() || shape.effect?.toLowerCase() || "none";
  const hasShadow = effect === "shadow" || effect === "glow" || effect === "outline";
  const shadowColor = shape.lineEffectColor || (effect === "glow" ? (shape.stroke || commonProps.stroke) : (effect === "shadow" ? "black" : undefined));
  const shadowBlur = shape.lineEffectIntensity != null ? shape.lineEffectIntensity / 5 : (effect === "glow" || effect === "shadow" ? 10 : 0);
  const shadowOpacity = effect === "glow" || effect === "shadow" ? 0.6 : 0;

  let startAngle = 0;
  let endAngle = 0;

  // We need the curve generation here first so we can accurately get tangents for the arrowheads
  let curvePts = pts;
  if (isCurve && pts.length === 4) {
    const dx = endX - startX;
    const dy = endY - startY;
    const len = Math.max(Math.sqrt(dx * dx + dy * dy), 1);
    const offset = Math.min(len * 0.2, 50); // curve offset
    const midX = (startX + endX) / 2;
    const midY = (startY + endY) / 2;
    curvePts = [startX, startY, midX - (dy / len) * offset, midY + (dx / len) * offset, endX, endY];
  }

  if (isElbow && pts.length === 4) {
    const cornerX = endX;
    const cornerY = startY;
    startAngle = getAngle(cornerX, cornerY, startX, startY);
    endAngle = getAngle(cornerX, cornerY, endX, endY);
  } else {
    // For standard lines, index 2,3 is the next point. 
    // For curvePts (6 items), index 2,3 is the bezier control point, giving exact tangent!
    startAngle = getAngle(curvePts[2] ?? endX, curvePts[3] ?? endY, startX, startY);
    endAngle = getAngle(curvePts[curvePts.length - 4] ?? startX, curvePts[curvePts.length - 3] ?? startY, endX, endY);
  }

  // Compute the visual center of the points for center-pivot rotation
  const allXs = pts.filter((_, i) => i % 2 === 0);
  const allYs = pts.filter((_, i) => i % 2 === 1);
  const midX = (Math.min(...allXs) + Math.max(...allXs)) / 2;
  const midY = (Math.min(...allYs) + Math.max(...allYs)) / 2;

  // Convert absolute points into coords relative to mid point
  const relPts = pts.map((v, i) => (i % 2 === 0 ? v - midX : v - midY));
  const relCurvePts = curvePts.map((v, i) => (i % 2 === 0 ? v - midX : v - midY));
  const relStartX = startX - midX;
  const relStartY = startY - midY;
  const relEndX = endX - midX;
  const relEndY = endY - midY;

  // Draw the actual stem (relative coordinates)
  let lineElement = null;
  let outlineElement = null;

  if (effect === "outline") {
    const outlineProps = {
      stroke: shape.lineEffectColor || "#bfdbfe",
      strokeWidth: commonProps.strokeWidth + (shape.lineEffectIntensity != null ? shape.lineEffectIntensity / 5 : 4),
      opacity: commonProps.opacity,
      lineCap: "round",
      lineJoin: "round",
    };
    if (isElbow && pts.length === 4) {
      // elbow outline - build rel points
      const relOutlinePoints = [
        relStartX, relStartY,
        relEndX, relStartY,
        relEndX, relEndY
      ];
      outlineElement = <Line points={relOutlinePoints} {...outlineProps} tension={0} />;
    } else {
      outlineElement = <Line points={relCurvePts} {...outlineProps} tension={isCurve ? 0.35 : 0} dash={commonProps.dash} />;
    }
  }

  if (isElbow && pts.length === 4) {
    const cornerX = endX;
    const cornerY = startY;
    const relCornerX = cornerX - midX;
    const relCornerY = cornerY - midY;
    lineElement = (
      <Line
        points={[relStartX, relStartY, relCornerX, relCornerY, relEndX, relEndY]}
        stroke={shape.stroke || commonProps.stroke}
        strokeWidth={commonProps.strokeWidth}
        opacity={commonProps.opacity}
        dash={commonProps.dash}
        tension={0}
        lineCap="round"
        lineJoin="miter"
        shadowForStrokeEnabled={hasShadow && effect !== "outline"}
        shadowColor={shadowColor}
        shadowBlur={shadowBlur}
        shadowOpacity={shadowOpacity}
      />
    );
  } else if (isWavy && pts.length === 4) {
    // Generate wavy path using SVG Path
    const len = Math.sqrt((relEndX-relStartX)**2 + (relEndY-relStartY)**2);
    const waves = Math.max(2, Math.round(len/40));
    const amp = (commonProps.strokeWidth||2) * 3;
    let d = `M ${relStartX} ${relStartY}`;
    for (let i = 0; i < waves; i++) {
      const t1 = (i+0.25)/waves, t2 = (i+0.75)/waves, t3 = (i+1)/waves;
      const px = (x) => relStartX + (relEndX-relStartX)*x;
      const py = (y) => relStartY + (relEndY-relStartY)*y;
      const perp = (t, sign) => {
        const nx = -(relEndY-relStartY)/len, ny = (relEndX-relStartX)/len;
        return { x: px(t) + sign*amp*nx, y: py(t) + sign*amp*ny };
      };
      const c1 = perp(t1, 1), c2 = perp(t2, -1);
      d += ` C ${c1.x} ${c1.y} ${c2.x} ${c2.y} ${px(t3)} ${py(t3)}`;
    }
    lineElement = (
      <Path data={d} stroke={shape.stroke||commonProps.stroke} strokeWidth={commonProps.strokeWidth}
        opacity={commonProps.opacity} fill="none" dash={commonProps.dash}
        shadowForStrokeEnabled={hasShadow&&effect!=="outline"} shadowColor={shadowColor} shadowBlur={shadowBlur} shadowOpacity={shadowOpacity}/>
    );
  } else if (isZigzag && pts.length === 4) {
    const len = Math.sqrt((relEndX-relStartX)**2 + (relEndY-relStartY)**2);
    const zigs = Math.max(2, Math.round(len/30));
    const amp = (commonProps.strokeWidth||2) * 3;
    const zigPts = [];
    for (let i = 0; i <= zigs; i++) {
      const t = i/zigs;
      const px = relStartX + (relEndX-relStartX)*t;
      const py = relStartY + (relEndY-relStartY)*t;
      const nx = -(relEndY-relStartY)/len, ny = (relEndX-relStartX)/len;
      const sign = i%2===0 ? 1 : -1;
      if (i===0||i===zigs) { zigPts.push(px, py); }
      else { zigPts.push(px+sign*amp*nx, py+sign*amp*ny); }
    }
    lineElement = (
      <Line points={zigPts} stroke={shape.stroke||commonProps.stroke} strokeWidth={commonProps.strokeWidth}
        opacity={commonProps.opacity} dash={commonProps.dash} tension={0} lineCap="round" lineJoin="round"
        shadowForStrokeEnabled={hasShadow&&effect!=="outline"} shadowColor={shadowColor} shadowBlur={shadowBlur} shadowOpacity={shadowOpacity}/>
    );
  } else {
    lineElement = (
      <Line
        points={relCurvePts}
        stroke={shape.stroke || commonProps.stroke}
        strokeWidth={commonProps.strokeWidth}
        opacity={commonProps.opacity}
        dash={commonProps.dash}
        tension={isCurve ? 0.35 : 0}
        lineCap="round"
        lineJoin="round"
        shadowForStrokeEnabled={hasShadow && effect !== "outline"}
        shadowColor={shadowColor}
        shadowBlur={shadowBlur}
        shadowOpacity={shadowOpacity}
      />
    );
  }

  return (
    <Group
      {...commonProps}
      name={shape.type || "arrow"}
      offsetX={midX}
      offsetY={midY}
      x={(commonProps.x || 0)}
      y={(commonProps.y || 0)}
    >
      {outlineElement}
      {lineElement}
      {renderEndpoint(
        shape.arrowStart || "none",
        relStartX,
        relStartY,
        startAngle,
        shape.arrowStartSize ?? shape.pointerWidth ?? 100,
        shape.stroke || commonProps.stroke,
        commonProps.strokeWidth,
        commonProps.opacity
      )}
      {renderEndpoint(
        shape.arrowEnd || (shape.type === "arrow" ? "arrow" : "none"),
        relEndX,
        relEndY,
        endAngle,
        shape.arrowEndSize ?? shape.pointerLength ?? 100,
        shape.stroke || commonProps.stroke,
        commonProps.strokeWidth,
        commonProps.opacity
      )}
    </Group>
  );
};

const PatternBrushLineComponent = ({ shape, commonProps }) => {
  const points = Array.isArray(shape.points) ? shape.points : [];
  if (points.length < 4) return null;

  const [iconImage] = useImage(shape.iconUrl || "", "anonymous");
  const spacing = Math.max(8, Number(shape.spacing) || 30);
  const iconWidth = Math.max(8, Number(shape.iconWidth) || 30);
  const iconHeight = Math.max(8, Number(shape.iconHeight) || 30);

  const stamps = React.useMemo(() => {
    const samples = [];
    let carry = 0;

    for (let i = 0; i < points.length - 2; i += 2) {
      const x1 = points[i];
      const y1 = points[i + 1];
      const x2 = points[i + 2];
      const y2 = points[i + 3];
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (!len) continue;

      let dist = carry === 0 ? 0 : spacing - carry;
      const angle = (Math.atan2(dy, dx) * 180) / Math.PI;

      while (dist <= len) {
        const t = dist / len;
        samples.push({ x: x1 + dx * t, y: y1 + dy * t, angle });
        dist += spacing;
      }

      carry = (len + carry) % spacing;
    }

    if (!samples.length) {
      samples.push({ x: points[0], y: points[1], angle: 0 });
    }

    return samples;
  }, [points, spacing]);

  return (
    <Group {...commonProps} key={shape.id}>
      {/* Hit path keeps selection/drag usable even with sparse icon stamps. */}
      <Line
        points={points}
        stroke={shape.stroke || "rgba(35,35,35,0.2)"}
        strokeWidth={Math.max(6, (shape.strokeWidth || 2) * 2)}
        opacity={iconImage ? 0 : (commonProps.opacity ?? 1)}
        lineCap="round"
        lineJoin="round"
        tension={shape.tension ?? 0.5}
      />
      {iconImage && stamps.map((stamp, idx) => (
        <KonvaImage
          key={`${shape.id}-stamp-${idx}`}
          image={iconImage}
          x={stamp.x}
          y={stamp.y}
          width={iconWidth}
          height={iconHeight}
          offsetX={iconWidth / 2}
          offsetY={iconHeight / 2}
          rotation={stamp.angle}
          listening={false}
        />
      ))}
    </Group>
  );
};

// ============================================================================
// TEXT PATH PATH-GENERATORS
// ============================================================================

const createTextPathData = (shape, width, height) => {
  const amount = shape.curveAmount || 0;
  if (!amount) return "";

  const w = width || 200;
  const h = height || 50;

  const curveStrength = (amount / 100) * (h * 2);
  const flip = shape.curveFlip ? -1 : 1;

  switch (shape.curve) {
    case 'Circular':
    case 'Arc':
      return `M 0 ${h / 2} Q ${w / 2} ${(h / 2) - curveStrength * flip} ${w} ${h / 2}`;

    case 'Wave':
      return `M 0 ${h / 2} C ${w / 4} ${(h / 2) - curveStrength * flip}, ${w * 0.75} ${(h / 2) + curveStrength * flip}, ${w} ${h / 2}`;

    case 'S-Curve':
      return `M 0 ${h / 2} C ${w * 0.25} ${(h / 2) + curveStrength * flip}, ${w * 0.75} ${(h / 2) - curveStrength * flip}, ${w} ${h / 2}`;

    case 'Circle': {
      // Full circle path
      const r = w / (2 * Math.PI);
      const cx = w / 2;
      const cy = h / 2 + r * flip;
      return `M ${cx - r} ${cy} a ${r} ${r} 0 1 ${flip > 0 ? 1 : 0} ${r * 2} 0 a ${r} ${r} 0 1 ${flip > 0 ? 1 : 0} ${-r * 2} 0`;
    }

    default:
      return "";
  }
};

// ============================================================================
// GENERIC INNER SHADOW SUPPORT (Phase 7b)
// ============================================================================

// Every ShapeEditPanel-routed type except rect/rectangle/circle/ellipse, which already
// cache + filter internally in KonvaRectComponent/KonvaCircleComponent. Mirrors
// editPanelRegistry.js's ShapeEditPanel entries -- text/image/line-family types have
// their own panels and never offer this control.
const INNER_SHADOW_WRAPPABLE_TYPES = new Set([
  'polygon', 'regularPolygon', 'path', 'star', 'wedge', 'ring', 'arc',
  'triangle', 'pentagon', 'hexagon',
  'bioCell', 'bioMitochondria', 'bioProtein', 'bioRibosome', 'bioPath', 'bioDNA',
  'bioChromosome', 'bioNeuron', 'bioVirus', 'bioAntibody', 'bioEnzyme',
  'bioAnimalCell', 'bioPlantCell', 'bioBasePair', 'bioProteinChain',
  'diamond', 'parallelogram', 'trapezoid', 'heart', 'cloud', 'cross', 'arrowShape',
  'database', 'document', 'delay', 'flowOr', 'storedData',
]);

// Wraps whatever a switch case rendered (a single Konva primitive or a Group of several)
// with the same cache-then-filter dance KonvaRectComponent/KonvaCircleComponent do inline.
// Works uniformly on both because Konva's .cache() rasterizes any node -- including a
// Group -- into one bitmap before InnerShadowFilter ever runs, so the filter (which only
// reads pixels) doesn't need to know what's inside.
const InnerShadowWrapper = ({ shape, children }) => {
  const nodeRef = React.useRef(null);
  const hasInnerShadow = shape.innerShadow?.enabled;
  const is = shape.innerShadow || {};

  React.useEffect(() => {
    const node = nodeRef.current;
    if (!node) return;
    if (hasInnerShadow) {
      const pad = Math.max(Math.abs(is.x || 0), Math.abs(is.y || 0)) + (is.blur || 0) + 20;
      node.cache({ pixelRatio: 2, padding: pad });
      node.filters([InnerShadowFilter]);
    } else {
      node.clearCache();
      node.filters(null);
    }
  }, [
    hasInnerShadow, is.x, is.y, is.blur, is.color, is.opacity,
    shape.width, shape.height, shape.fill, shape.fillConfig,
    shape.stroke, shape.strokeWidth, shape.opacity,
  ]);

  return React.cloneElement(children, {
    ref: nodeRef,
    innerShadowColor: is.color || '#000000',
    innerShadowBlur: is.blur || 0,
    innerShadowOffsetX: is.x || 0,
    innerShadowOffsetY: is.y || 0,
    innerShadowOpacity: is.opacity || 0,
  });
};

// ============================================================================
// KONVA SHAPE CONFIGURATION
// ============================================================================

export const KonvaShapeRenderer = {
  render: (shape, customCommonProps) => {

    // Normalize dash: ensure number becomes [n,n], arrays are preserved
    const normalizedDash = (() => {
      if (!shape.dash) return undefined;
      if (Array.isArray(shape.dash)) return shape.dash;
      if (typeof shape.dash === 'number') return [shape.dash, shape.dash];
      return undefined;
    })();

    // Evaluate standard styling overrides from the panel editors if they exist
    const isEditingModeProperties = {
      opacity: shape.opacity ?? 1,
      stroke: shape.stroke,
      strokeWidth: shape.strokeWidth != null && !isNaN(Number(shape.strokeWidth)) ? Number(shape.strokeWidth) : undefined,
      dash: normalizedDash,
      scaleX: shape.scaleX ?? shape.scale ?? 1,
      scaleY: shape.scaleY ?? shape.scale ?? 1,
      strokeScaleEnabled: false,
      // Phase 7c: applied here (not per-shape-type) so every shape gets it uniformly --
      // a plain Konva/canvas compositing property, universally supported, no Tier A/B split.
      globalCompositeOperation: shape.blendMode || 'source-over',
      // Additional properties handled specific to components
    };

    if (shape.glowEffect && shape.glowEffect.enabled) {
      // Glow: centered shadow with no offset (applied first, dropShadow overrides if also enabled)
      isEditingModeProperties.shadowColor = shape.glowEffect.color || '#4f9eff';
      isEditingModeProperties.shadowBlur = shape.glowEffect.blur || 10;
      isEditingModeProperties.shadowOffsetX = 0;
      isEditingModeProperties.shadowOffsetY = 0;
      isEditingModeProperties.shadowOpacity = shape.glowEffect.opacity ?? 0.6;
    }

    if (shape.dropShadow && shape.dropShadow.enabled) {
      isEditingModeProperties.shadowColor = shape.dropShadow.color || 'black';
      isEditingModeProperties.shadowBlur = shape.dropShadow.blur || 0;
      isEditingModeProperties.shadowOffsetX = shape.dropShadow.x || 0;
      isEditingModeProperties.shadowOffsetY = shape.dropShadow.y || 0;
      isEditingModeProperties.shadowOpacity = shape.dropShadow.opacity ?? 0.5;
    }

    if (shape.innerShadow && shape.innerShadow.enabled) {
      // Inner shadow: use negative shadow offset outside the shape bounds to simulate inset
      // Konva doesn't support true inner shadow, but we can simulate via filters if needed
      // For now, store it in properties — it won't visually affect Konva but is preserved in export
      // We will default to a slightly modified drop shadow if true inner is unavailable.
    }

    // Gradient fill: computed here (not per-component) so every shape type gets it, not
    // just rect/circle. Without this, ShapeEditPanel's bogus `fill: "url(#dynamic-grad)"`
    // string reaches Konva unresolved on ~35 shape types and renders solid black.
    const fillProps = GradientUtils.getKonvaGradientProps(shape);

    const commonProps = { ...customCommonProps, ...isEditingModeProperties, ...fillProps };

    // The compound shapes below (diamond..storedData, bio*) build their own Path/Circle/Rect
    // primitives inside a plain Group instead of spreading commonProps onto the filled element,
    // so they need the same gradient-vs-solid choice applied to each one's own `fill` explicitly.
    const bodyFillProps = (fallback) => (shape.fillConfig ? fillProps : { fill: shape.fill || fallback });

    const renderedShapeElement = (() => {
    switch (shape.type) {
      case "rect":
      case "rectangle": {
        return <KonvaRectComponent key={shape.id} commonProps={commonProps} shape={shape} />;
      }

      case "circle": {
        return <KonvaCircleComponent key={shape.id} commonProps={commonProps} shape={shape} />;
      }

      case "text":
      case "label": {
        let textValue = typeof shape.text === "string" ? shape.text : "";

        // Apply list styles if necessary (bullet or numbered)
        if (shape.listStyle && textValue) {
          const lines = textValue.split('\n');
          const indentStr = " ".repeat((shape.indent || 0) * 4);

          textValue = lines.map((line, index) => {
            if (shape.listStyle === "bullet") {
              return `${indentStr}• ${line}`;
            } else if (shape.listStyle === "number") {
              return `${indentStr}${index + 1}. ${line}`;
            }
            return `${indentStr}${line}`;
          }).join('\n');
        } else if (shape.indent > 0) {
          const lines = textValue.split('\n');
          const indentStr = " ".repeat((shape.indent || 0) * 4);
          textValue = lines.map(line => `${indentStr}${line}`).join('\n');
        }

        const fontSize = Number.isFinite(Number(shape.fontSize)) ? Number(shape.fontSize) : 16;
        const fill = typeof shape.fill === "string" ? shape.fill : shapeColors.fallbackFill;
        const explicitWidth = shape.width && shape.width > 0 ? Number(shape.width) : undefined;
        // The core issue with rotation was enforcing a custom offsetX/Y based on a guessed logic.
        // Konva's native Transformer and getTransformInPlaceUtils handle top-left anchors natively
        // perfectly via getClientRect()! We just pass width if defined.

        const textShadowConf = shape.textShadow?.enabled ? {
          shadowColor: shape.textShadow.color || "black",
          shadowBlur: 4,
          shadowOffsetX: shape.textShadow.x || 2,
          shadowOffsetY: shape.textShadow.y || 2,
          shadowOpacity: 0.8
        } : {};

        // Extract curve properties to determine if we render a TextPath instead
        if (shape.curve && shape.curve !== "None" && shape.curveAmount !== 0) {
          const curveWidth = explicitWidth || 200;
          const curveHeight = fontSize * 2;
          const pathData = createTextPathData(shape, curveWidth, curveHeight);
          const hasBg = shape.bgFill && shape.bgFill !== "transparent";
          const pad = shape.bgPadding || 0;

          const textPathEl = (
            <TextPath
              text={textValue}
              fontFamily={shape.fontFamily || "Arial"}
              fontSize={fontSize}
              fill={fill}
              align={shape.align || "left"}
              fontStyle={shape.fontStyle}
              textDecoration={shape.textDecoration}
              letterSpacing={shape.letterSpacing || 0}
              data={pathData}
              {...textShadowConf}
            />
          );

          if (hasBg) {
            return (
              <Group {...commonProps} key={shape.id}>
                <Rect
                  x={-pad}
                  y={-pad}
                  width={curveWidth + pad * 2}
                  height={curveHeight + pad * 2}
                  fill={shape.bgFill}
                  cornerRadius={shape.bgCornerRadius || 0}
                  stroke={shape.bgStroke && shape.bgStroke !== "transparent" ? shape.bgStroke : undefined}
                  strokeWidth={shape.bgStrokeWidth || 0}
                />
                {textPathEl}
              </Group>
            );
          }

          return (
            <Group {...commonProps} key={shape.id}>
              {textPathEl}
            </Group>
          );
        }

        const hasBg = shape.bgFill && shape.bgFill !== "transparent";

        if (hasBg) {
          return (
            <KonvaTextWithBg
              key={shape.id}
              commonProps={commonProps}
              shape={shape}
              textValue={textValue}
              fontSize={fontSize}
              fill={fill}
              explicitWidth={explicitWidth}
              textShadowConf={textShadowConf}
            />
          );
        }

        return (
          <Text
            {...commonProps}
            key={shape.id}
            text={textValue}
            fontFamily={shape.fontFamily || "Arial"}
            fontSize={fontSize}
            fill={fill}
            width={explicitWidth}
            align={shape.align || "left"}
            verticalAlign={shape.vAlign || "top"}
            fontStyle={shape.fontStyle}
            textDecoration={shape.textDecoration}
            letterSpacing={shape.letterSpacing || 0}
            lineHeight={shape.lineSpacing || 1}
            {...textShadowConf}
          />
        );
      }

      case "image":
      case "img":
      case "sprite":
        return <KonvaImageComponent key={shape.id} commonProps={commonProps} shape={shape} />;

      case "line":
      case "polyline":
      case "connector":
      case "arrow": {
        return (
          <KonvaLineComponent
            commonProps={commonProps}
            shape={shape}
            key={shape.id}
          />
        );
      }

      case "pattern-line": {
        return <PatternBrushLineComponent key={shape.id} commonProps={commonProps} shape={shape} />;
      }

      // Explicitly register missing shape types we added to the editor panel registry mapping earlier
      case "regularPolygon":
      case "triangle":
      case "pentagon":
      case "hexagon":
        return (
          <RegularPolygon
            {...commonProps}
            key={shape.id}
            sides={shape.sides || 3}
            radius={shape.radius || 50}
          />
        );

      case "star":
        return (
          <Star
            {...commonProps}
            key={shape.id}
            numPoints={shape.numPoints || 5}
            innerRadius={shape.innerRadius || 20}
            outerRadius={shape.outerRadius || 50}
          />
        );

      case "wedge":
        return (
          <Wedge
            {...commonProps}
            key={shape.id}
            radius={shape.radius || 50}
            angle={shape.angle || 60}
          />
        );

      case "ring":
        return (
          <Ring
            {...commonProps}
            key={shape.id}
            innerRadius={shape.innerRadius || 30}
            outerRadius={shape.outerRadius || 50}
          />
        );

      case "arc":
        return (
          <Arc
            {...commonProps}
            key={shape.id}
            innerRadius={shape.innerRadius || 30}
            outerRadius={shape.outerRadius || 50}
            angle={shape.angle || 60}
          />
        );

      // ── Biology-specific shapes ─────────────────────────────
      case "bioCell": {
        const w = shape.width || 140;
        const h = shape.height || 100;
        const nrx = w * (shape.nucleusRx || 0.3);
        const nry = h * (shape.nucleusRy || 0.3);
        return (
          <Group {...commonProps} key={shape.id}>
            <Path
              data={`M ${-w/2} 0 a ${w/2} ${h/2} 0 1 1 ${w} 0 a ${w/2} ${h/2} 0 1 1 ${-w} 0`}
              {...bodyFillProps('#c8c8e8')}
              stroke={shape.stroke || '#a0a0c8'}
              strokeWidth={shape.strokeWidth || 2}
              opacity={shape.opacity || 1}
            />
            <Path
              data={`M ${-nrx} 0 a ${nrx} ${nry} 0 1 1 ${nrx*2} 0 a ${nrx} ${nry} 0 1 1 ${-nrx*2} 0`}
              fill={shape.nucleusFill || '#8080c8'}
              opacity={0.5}
            />
          </Group>
        );
      }

      case "bioMitochondria": {
        const w = shape.width || 130;
        const h = shape.height || 70;
        const rx = w / 2;
        const ry = h / 2;
        return (
          <Group {...commonProps} key={shape.id}>
            <Path
              data={`M ${-rx} 0 a ${rx} ${ry} 0 1 1 ${rx*2} 0 a ${rx} ${ry} 0 1 1 ${-rx*2} 0`}
              {...bodyFillProps('#c8c8e8')}
              stroke={shape.stroke || '#a0a0c8'}
              strokeWidth={shape.strokeWidth || 2}
              opacity={shape.opacity || 1}
            />
            {/* Inner folds (cristae) */}
            {[-rx*0.3, 0, rx*0.3].map((cx, i) => (
              <Path
                key={i}
                data={`M ${cx} ${-ry*0.6} Q ${cx + rx*0.2} 0 ${cx} ${ry*0.6}`}
                fill="none"
                stroke={shape.stroke || '#a0a0c8'}
                strokeWidth={(shape.strokeWidth || 2) * 0.7}
                opacity={0.6}
              />
            ))}
          </Group>
        );
      }

      case "bioProtein": {
        const w = shape.width || 100;
        const h = shape.height || 80;
        const sx = w / 40;
        const sy = h / 40;
        return (
          <Group {...commonProps} key={shape.id}>
            <Path
              data={`M ${-w/2} 0 Q ${-w*0.4} ${-h*0.5} 0 ${-h*0.25} Q ${w*0.4} 0 ${w/2} ${-h*0.25} Q ${w*0.6} ${h*0.5} ${w*0.3} ${h/2} Q 0 ${h*0.3} ${-w*0.4} ${h/2} Q ${-w*0.6} ${h*0.2} ${-w/2} 0 Z`}
              {...bodyFillProps('#c8c8e8')}
              stroke={shape.stroke || '#a0a0c8'}
              strokeWidth={shape.strokeWidth || 2}
              opacity={shape.opacity || 1}
            />
          </Group>
        );
      }

      case "bioRibosome": {
        const w = shape.width || 80;
        const h = shape.height || 70;
        const r1 = Math.min(w, h) * 0.35;
        const r2 = r1 * 0.65;
        return (
          <Group {...commonProps} key={shape.id}>
            <Circle
              x={-r2 * 0.3}
              y={r2 * 0.2}
              radius={r1}
              {...bodyFillProps('#c8c8e8')}
              stroke={shape.stroke || '#a0a0c8'}
              strokeWidth={shape.strokeWidth || 2}
              opacity={shape.opacity || 1}
            />
            <Circle
              x={r1 * 0.5}
              y={-r1 * 0.4}
              radius={r2}
              {...bodyFillProps('#c8c8e8')}
              stroke={shape.stroke || '#a0a0c8'}
              strokeWidth={shape.strokeWidth || 2}
              opacity={shape.opacity || 1}
            />
          </Group>
        );
      }

      // Generic SVG path shape
      case "path":
      case "bioPath":
        return (
          <Path
            {...commonProps}
            key={shape.id}
            data={shape.pathData || shape.data || ''}
          />
        );

      // ── New Diagram Shapes ──────────────────────────────────────
      case "diamond": {
        const w = shape.width || 100, h = shape.height || 100;
        return (
          <Group {...commonProps} key={shape.id}>
            <Path data={`M 0 ${-h/2} L ${w/2} 0 L 0 ${h/2} L ${-w/2} 0 Z`}
              {...bodyFillProps('#c8c8e8')} stroke={shape.stroke||'#a0a0c8'} strokeWidth={shape.strokeWidth||2} opacity={shape.opacity||1}/>
          </Group>
        );
      }
      case "parallelogram": {
        const w = shape.width||120, h = shape.height||80, sk = shape.skewX||20;
        return (
          <Group {...commonProps} key={shape.id}>
            <Path data={`M ${-w/2+sk} ${-h/2} L ${w/2} ${-h/2} L ${w/2-sk} ${h/2} L ${-w/2} ${h/2} Z`}
              {...bodyFillProps('#c8c8e8')} stroke={shape.stroke||'#a0a0c8'} strokeWidth={shape.strokeWidth||2} opacity={shape.opacity||1}/>
          </Group>
        );
      }
      case "trapezoid": {
        const w = shape.width||140, h = shape.height||80, tw = shape.topWidth||80;
        return (
          <Group {...commonProps} key={shape.id}>
            <Path data={`M ${-tw/2} ${-h/2} L ${tw/2} ${-h/2} L ${w/2} ${h/2} L ${-w/2} ${h/2} Z`}
              {...bodyFillProps('#c8c8e8')} stroke={shape.stroke||'#a0a0c8'} strokeWidth={shape.strokeWidth||2} opacity={shape.opacity||1}/>
          </Group>
        );
      }
      case "heart": {
        const w = shape.width||100, h = shape.height||90;
        const hw = w/2, hh = h/2;
        return (
          <Group {...commonProps} key={shape.id}>
            <Path data={`M 0 ${hh*0.5} C ${-hw*1.5} ${-hh*0.3} ${-hw*1.8} ${-hh*1.2} ${-hw} ${-hh*0.8} C ${-hw*0.3} ${-hh*1.3} 0 ${-hh*0.6} 0 ${-hh*0.4} C 0 ${-hh*0.6} ${hw*0.3} ${-hh*1.3} ${hw} ${-hh*0.8} C ${hw*1.8} ${-hh*1.2} ${hw*1.5} ${-hh*0.3} 0 ${hh*0.5} Z`}
              {...bodyFillProps('#e8c8c8')} stroke={shape.stroke||'#c8a0a0'} strokeWidth={shape.strokeWidth||2} opacity={shape.opacity||1}/>
          </Group>
        );
      }
      case "cloud": {
        const w = shape.width||140, h = shape.height||90;
        const r1=h*0.35, r2=h*0.28, r3=h*0.22;
        const cx=-w*0.2, cy=h*0.05;
        return (
          <Group {...commonProps} key={shape.id}>
            <Path data={`M ${-w/2+r3} ${h/4} A${r3} ${r3} 0 0 1 ${-w/2+r3} ${h/4-r3*2} A${r2} ${r2} 0 0 1 ${cx} ${-h/2+r1} A${r1} ${r1} 0 0 1 ${w*0.15} ${-h/4} A${r2} ${r2} 0 0 1 ${w/2-r3} ${h/4-r3*2} A${r3} ${r3} 0 0 1 ${w/2-r3} ${h/4} Z`}
              {...bodyFillProps('#c8c8e8')} stroke={shape.stroke||'#a0a0c8'} strokeWidth={shape.strokeWidth||2} opacity={shape.opacity||1}/>
          </Group>
        );
      }
      case "cross": {
        const w = shape.width||100, h = shape.height||100, aw = shape.armWidth||30;
        const ax = aw/2, ay = aw/2;
        return (
          <Group {...commonProps} key={shape.id}>
            <Path data={`M ${-ax} ${-h/2} H ${ax} V ${-ay} H ${w/2} V ${ay} H ${ax} V ${h/2} H ${-ax} V ${ay} H ${-w/2} V ${-ay} H ${-ax} Z`}
              {...bodyFillProps('#c8c8e8')} stroke={shape.stroke||'#a0a0c8'} strokeWidth={shape.strokeWidth||2} opacity={shape.opacity||1}/>
          </Group>
        );
      }
      case "arrowShape": {
        const w = shape.width||120, h = shape.height||80;
        const neck = h*0.55, tip = w*0.6;
        return (
          <Group {...commonProps} key={shape.id}>
            <Path data={`M ${-w/2} ${-neck/2} H ${tip-w/2} V ${-h/2} L ${w/2} 0 L ${tip-w/2} ${h/2} V ${neck/2} H ${-w/2} Z`}
              {...bodyFillProps('#c8c8e8')} stroke={shape.stroke||'#a0a0c8'} strokeWidth={shape.strokeWidth||2} opacity={shape.opacity||1}/>
          </Group>
        );
      }
      case "database": {
        const w = shape.width||100, h = shape.height||120, ry = h*0.1;
        return (
          <Group {...commonProps} key={shape.id}>
            <Path data={`M ${-w/2} ${-h/2+ry} A ${w/2} ${ry} 0 0 0 ${w/2} ${-h/2+ry} L ${w/2} ${h/2-ry} A ${w/2} ${ry} 0 0 1 ${-w/2} ${h/2-ry} Z`}
              {...bodyFillProps('#c8c8e8')} stroke={shape.stroke||'#a0a0c8'} strokeWidth={shape.strokeWidth||2} opacity={shape.opacity||1}/>
            <Path data={`M ${-w/2} ${-h/2+ry} A ${w/2} ${ry} 0 0 1 ${w/2} ${-h/2+ry}`}
              fill="none" stroke={shape.stroke||'#a0a0c8'} strokeWidth={shape.strokeWidth||2} opacity={shape.opacity||1}/>
          </Group>
        );
      }
      case "document": {
        const w = shape.width||140, h = shape.height||90;
        return (
          <Group {...commonProps} key={shape.id}>
            <Path data={`M ${-w/2} ${-h/2} H ${w/2} V ${h/2-h*0.2} Q ${w*0.2} ${h/2+h*0.1} 0 ${h/2-h*0.1} Q ${-w*0.2} ${h/2-h*0.3} ${-w/2} ${h/2-h*0.1} Z`}
              {...bodyFillProps('#c8c8e8')} stroke={shape.stroke||'#a0a0c8'} strokeWidth={shape.strokeWidth||2} opacity={shape.opacity||1}/>
          </Group>
        );
      }
      case "delay": {
        const w = shape.width||140, h = shape.height||80, rr = h/2;
        return (
          <Group {...commonProps} key={shape.id}>
            <Path data={`M ${-w/2} ${-h/2} H ${w/2-rr} A ${rr} ${rr} 0 0 1 ${w/2-rr} ${h/2} H ${-w/2} Z`}
              {...bodyFillProps('#c8c8e8')} stroke={shape.stroke||'#a0a0c8'} strokeWidth={shape.strokeWidth||2} opacity={shape.opacity||1}/>
          </Group>
        );
      }
      case "storedData": {
        const w = shape.width||140, h = shape.height||80, rr = h/4;
        return (
          <Group {...commonProps} key={shape.id}>
            <Path data={`M ${-w/2+rr} ${-h/2} H ${w/2} A ${rr} ${rr} 0 0 1 ${w/2} ${h/2} H ${-w/2+rr} A ${rr} ${rr} 0 0 0 ${-w/2+rr} ${-h/2} Z`}
              {...bodyFillProps('#c8c8e8')} stroke={shape.stroke||'#a0a0c8'} strokeWidth={shape.strokeWidth||2} opacity={shape.opacity||1}/>
          </Group>
        );
      }
      case "flowOr": {
        const r = Math.min(shape.width||80, shape.height||80)/2;
        return (
          <Group {...commonProps} key={shape.id}>
            <Circle radius={r} {...bodyFillProps('#c8c8e8')} stroke={shape.stroke||'#a0a0c8'} strokeWidth={shape.strokeWidth||2} opacity={shape.opacity||1}/>
            <Line points={[-r,0,r,0]} stroke={shape.stroke||'#a0a0c8'} strokeWidth={(shape.strokeWidth||2)*0.7}/>
            <Line points={[0,-r,0,r]} stroke={shape.stroke||'#a0a0c8'} strokeWidth={(shape.strokeWidth||2)*0.7}/>
          </Group>
        );
      }

      // ── Advanced Biology Shapes ─────────────────────────────────
      case "bioDNA": {
        const w = shape.width||80, h = shape.height||160;
        const steps = 4, sw = shape.strokeWidth||2;
        const pts = Array.from({length:steps+1}, (_,i)=>i/steps);
        return (
          <Group {...commonProps} key={shape.id}>
            <Path data={pts.reduce((d,t,i)=>{const y=-h/2+t*h;const x=w*0.3*Math.sin(t*Math.PI*2);return i===0?`M ${x} ${y}`:`${d} Q ${x+w*0.4} ${y-h/(steps*2)} ${x} ${y}`;}, '')}
              fill="none" stroke={shape.stroke||'#a0a0c8'} strokeWidth={sw} opacity={shape.opacity||1}/>
            <Path data={pts.reduce((d,t,i)=>{const y=-h/2+t*h;const x=-w*0.3*Math.sin(t*Math.PI*2);return i===0?`M ${x} ${y}`:`${d} Q ${x-w*0.4} ${y-h/(steps*2)} ${x} ${y}`;}, '')}
              fill="none" stroke={shape.stroke||'#a0a0c8'} strokeWidth={sw} opacity={shape.opacity||1}/>
            {pts.filter((_,i)=>i>0&&i<pts.length-1).map((t,i)=>{
              const y=-h/2+t*h;
              const x1=w*0.3*Math.sin(t*Math.PI*2), x2=-w*0.3*Math.sin(t*Math.PI*2);
              return <Line key={i} points={[x1,y,x2,y]} stroke={shape.fill||'#c8c8e8'} strokeWidth={sw*1.5}/>;
            })}
          </Group>
        );
      }
      case "bioChromosome": {
        const w = shape.width||60, h = shape.height||140, hw = w/2, hh = h/2;
        const armH = hh*0.45, arm = hw*0.45;
        return (
          <Group {...commonProps} key={shape.id}>
            <Path data={`M ${-arm} ${-hh} A ${arm} ${arm} 0 0 0 ${arm} ${-hh} V ${-armH} A ${hw} ${hw} 0 0 1 ${arm} ${armH} V ${hh} A ${arm} ${arm} 0 0 1 ${-arm} ${hh} V ${armH} A ${hw} ${hw} 0 0 0 ${-arm} ${-armH} Z`}
              {...bodyFillProps('#c8c8e8')} stroke={shape.stroke||'#a0a0c8'} strokeWidth={shape.strokeWidth||2} opacity={shape.opacity||1}/>
            <Ellipse radiusX={hw*0.8} radiusY={hh*0.06} fill={shape.stroke||'#a0a0c8'} opacity={0.5}/>
          </Group>
        );
      }
      case "bioNeuron": {
        const w = shape.width||140, h = shape.height||140;
        const r = Math.min(w,h)*0.12, sw = shape.strokeWidth||2;
        const dendrites = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0]];
        const dLen = Math.min(w,h)*0.34;
        return (
          <Group {...commonProps} key={shape.id}>
            {dendrites.map(([dx,dy],i)=>(
              <Line key={i} points={[0,0,dx*dLen,dy*dLen]} stroke={shape.stroke||'#a0a0c8'} strokeWidth={sw*0.8} opacity={shape.opacity||1}/>
            ))}
            <Line points={[0,0,0,h*0.45]} stroke={shape.stroke||'#a0a0c8'} strokeWidth={sw*1.4} opacity={shape.opacity||1}/>
            <Circle radius={r} {...bodyFillProps('#c8c8e8')} stroke={shape.stroke||'#a0a0c8'} strokeWidth={sw} opacity={shape.opacity||1}/>
          </Group>
        );
      }
      case "bioVirus": {
        const r = Math.min(shape.width||120, shape.height||120)/2;
        const spikes = shape.spikes||8, sw = shape.strokeWidth||2;
        const spikeLen = r*0.45;
        return (
          <Group {...commonProps} key={shape.id}>
            {Array.from({length:spikes},(_,i)=>{
              const a = (i/spikes)*Math.PI*2;
              return <Line key={i} points={[Math.cos(a)*r,Math.sin(a)*r,Math.cos(a)*(r+spikeLen),Math.sin(a)*(r+spikeLen)]}
                stroke={shape.stroke||'#a0a0c8'} strokeWidth={sw} lineCap="round"/>;
            })}
            <Circle radius={r} {...bodyFillProps('#c8c8e8')} stroke={shape.stroke||'#a0a0c8'} strokeWidth={sw} opacity={shape.opacity||1}/>
          </Group>
        );
      }
      case "bioAntibody": {
        const w = shape.width||100, h = shape.height||120, sw = shape.strokeWidth||2;
        const aw = w*0.4, ah = h*0.35, stemH = h*0.45, er = w*0.16;
        return (
          <Group {...commonProps} key={shape.id}>
            <Line points={[0,h/2,0,ah-h/2+stemH*0.1]} stroke={shape.stroke||'#a0a0c8'} strokeWidth={sw*1.2} lineCap="round" opacity={shape.opacity||1}/>
            <Line points={[0,stemH*0.1-h/2,aw,-h/2+ah*0.3]} stroke={shape.stroke||'#a0a0c8'} strokeWidth={sw} lineCap="round" opacity={shape.opacity||1}/>
            <Line points={[0,stemH*0.1-h/2,-aw,-h/2+ah*0.3]} stroke={shape.stroke||'#a0a0c8'} strokeWidth={sw} lineCap="round" opacity={shape.opacity||1}/>
            <Circle x={aw} y={-h/2+ah*0.3} radius={er} {...bodyFillProps('#c8c8e8')} stroke={shape.stroke||'#a0a0c8'} strokeWidth={sw} opacity={shape.opacity||1}/>
            <Circle x={-aw} y={-h/2+ah*0.3} radius={er} {...bodyFillProps('#c8c8e8')} stroke={shape.stroke||'#a0a0c8'} strokeWidth={sw} opacity={shape.opacity||1}/>
          </Group>
        );
      }
      case "bioEnzyme": {
        const w = shape.width||100, h = shape.height||90, sw = shape.strokeWidth||2;
        const hw = w/2, hh = h/2;
        return (
          <Group {...commonProps} key={shape.id}>
            <Path data={`M ${-hw} 0 Q ${-hw*0.8} ${-hh*1.4} 0 ${-hh*0.7} Q ${hw*0.8} ${-hh*0.3} ${hw*0.6} ${-hh*1.1} Q ${hw*1.4} ${-hh*0.4} ${hw} 0 Q ${hw*1.4} ${hh*0.4} ${hw*0.6} ${hh*1.1} Q 0 ${hh*0.5} ${-hw*0.5} ${hh*1.0} Q ${-hw*1.2} ${hh*0.3} ${-hw} 0 Z`}
              {...bodyFillProps('#c8c8e8')} stroke={shape.stroke||'#a0a0c8'} strokeWidth={sw} opacity={shape.opacity||1}/>
          </Group>
        );
      }
      case "bioAnimalCell": {
        const w = shape.width||140, h = shape.height||140, r = Math.min(w,h)/2;
        return (
          <Group {...commonProps} key={shape.id}>
            <Circle radius={r} {...bodyFillProps('#d8d8f0')} stroke={shape.stroke||'#a0a0c8'} strokeWidth={shape.strokeWidth||2} opacity={shape.opacity||1}/>
            <Circle radius={r*0.22} fill={shape.stroke||'#a0a0c8'} opacity={0.45}/>
            <Circle x={r*0.4} y={-r*0.4} radius={r*0.12} fill={shape.stroke||'#a0a0c8'} opacity={0.3}/>
            <Circle x={-r*0.35} y={r*0.4} radius={r*0.08} fill={shape.stroke||'#a0a0c8'} opacity={0.3}/>
          </Group>
        );
      }
      case "bioPlantCell": {
        const w = shape.width||140, h = shape.height||140, sw = shape.strokeWidth||2;
        const hw = w/2, hh = h/2;
        return (
          <Group {...commonProps} key={shape.id}>
            <Rect width={w} height={h} x={-hw} y={-hh} cornerRadius={6} {...bodyFillProps('#c8e8c8')} stroke={shape.stroke||'#80a880'} strokeWidth={sw} opacity={shape.opacity||1}/>
            <Rect width={w*0.85} height={h*0.85} x={-hw*0.85} y={-hh*0.85} cornerRadius={4} fill="none" stroke={shape.stroke||'#80a880'} strokeWidth={sw*0.6} opacity={0.5}/>
            <Circle radius={Math.min(w,h)*0.18} fill={shape.stroke||'#80a880'} opacity={0.4}/>
          </Group>
        );
      }
      case "bioBasePair": {
        const w = shape.width||140, h = shape.height||40, sw = shape.strokeWidth||2;
        const bw = w*0.38, bh = h*0.7, gap = w*0.08;
        return (
          <Group {...commonProps} key={shape.id}>
            <Rect x={-w/2} y={-bh/2} width={bw} height={bh} cornerRadius={3} {...bodyFillProps('#c8c8e8')} stroke={shape.stroke||'#a0a0c8'} strokeWidth={sw}/>
            <Rect x={w/2-bw} y={-bh/2} width={bw} height={bh} cornerRadius={3} {...bodyFillProps('#c8e8c8')} stroke={shape.stroke||'#80a880'} strokeWidth={sw}/>
            <Line points={[-w/2+bw,0,w/2-bw,0]} stroke={shape.stroke||'#a0a0c8'} strokeWidth={sw} dash={[4,3]}/>
          </Group>
        );
      }
      case "bioProteinChain": {
        const w = shape.width||180, h = shape.height||60, sw = shape.strokeWidth||2;
        const n = shape.nodes||6, step = w/(n-1), r = Math.min(h*0.3, step*0.35);
        const pts = Array.from({length:n},(_,i)=>({x:-w/2+i*step, y:Math.sin(i*1.2)*h*0.2}));
        return (
          <Group {...commonProps} key={shape.id}>
            {pts.slice(0,-1).map((p,i)=>(
              <Line key={i} points={[p.x,p.y,pts[i+1].x,pts[i+1].y]} stroke={shape.stroke||'#a0a0c8'} strokeWidth={sw} lineCap="round"/>
            ))}
            {pts.map((p,i)=>(
              <Circle key={i} x={p.x} y={p.y} radius={r} {...(i%2===0 ? bodyFillProps('#c8c8e8') : { fill: '#c8e8c8' })} stroke={shape.stroke||'#a0a0c8'} strokeWidth={sw}/>
            ))}
          </Group>
        );
      }

       // Freehand drawn shape
       case "freehand":
       case "pencil": {
         const pts = shape.points || [];
         if (pts.length < 4) return null;

         const lineStyle = shape.lineStyle || 'single';
         const offsetDistance = 3; // Distance between parallel lines

         // Function to create offset points for parallel lines
         const getOffsetPoints = (points, offset) => {
           const offsetPts = [];
           for (let i = 0; i < points.length - 2; i += 2) {
             const x1 = points[i];
             const y1 = points[i + 1];
             const x2 = points[i + 2];
             const y2 = points[i + 3];

             // Calculate perpendicular direction
             const dx = x2 - x1;
             const dy = y2 - y1;
             const len = Math.sqrt(dx * dx + dy * dy);
             const nx = -dy / len * offset;
             const ny = dx / len * offset;

             offsetPts.push(x1 + nx, y1 + ny);
             if (i === points.length - 4) {
               offsetPts.push(x2 + nx, y2 + ny);
             }
           }
           return offsetPts;
         };

         if (lineStyle === 'single') {
           return (
             <Line
               {...commonProps}
               key={shape.id}
               points={pts}
               tension={0.4}
               lineCap="round"
               lineJoin="round"
               stroke={shape.stroke || '#232323'}
               strokeWidth={shape.strokeWidth || 3}
               fill={undefined}
             />
           );
         } else if (lineStyle === 'double') {
           const offsetPts = getOffsetPoints(pts, offsetDistance);
           return (
             <Group {...commonProps} key={shape.id}>
               <Line
                 points={pts}
                 tension={0.4}
                 lineCap="round"
                 lineJoin="round"
                 stroke={shape.stroke || '#232323'}
                 strokeWidth={shape.strokeWidth || 3}
                 fill={undefined}
               />
               <Line
                 points={offsetPts}
                 tension={0.4}
                 lineCap="round"
                 lineJoin="round"
                 stroke={shape.stroke || '#232323'}
                 strokeWidth={shape.strokeWidth || 3}
                 fill={undefined}
               />
             </Group>
           );
         } else if (lineStyle === 'multiple') {
           const offsetPts1 = getOffsetPoints(pts, offsetDistance);
           const offsetPts2 = getOffsetPoints(pts, -offsetDistance);
           return (
             <Group {...commonProps} key={shape.id}>
               <Line
                 points={offsetPts2}
                 tension={0.4}
                 lineCap="round"
                 lineJoin="round"
                 stroke={shape.stroke || '#232323'}
                 strokeWidth={shape.strokeWidth || 3}
                 fill={undefined}
               />
               <Line
                 points={pts}
                 tension={0.4}
                 lineCap="round"
                 lineJoin="round"
                 stroke={shape.stroke || '#232323'}
                 strokeWidth={shape.strokeWidth || 3}
                 fill={undefined}
               />
               <Line
                 points={offsetPts1}
                 tension={0.4}
                 lineCap="round"
                 lineJoin="round"
                 stroke={shape.stroke || '#232323'}
                 strokeWidth={shape.strokeWidth || 3}
                 fill={undefined}
               />
             </Group>
           );
         }

         return (
           <Line
             {...commonProps}
             key={shape.id}
             points={pts}
             tension={0.4}
             lineCap="round"
             lineJoin="round"
             stroke={shape.stroke || '#232323'}
             strokeWidth={shape.strokeWidth || 3}
             fill={undefined}
           />
         );
       }
    }
    })();

    // Inner shadow needs its node cached + filtered (see InnerShadowFilter above), which
    // Tier A (rect/circle) already does internally in KonvaRectComponent/KonvaCircleComponent
    // -- skip those here to avoid caching twice. Every other ShapeEditPanel-routed type
    // (the same Tier B list the gradient fix above covers) gets it generically instead of
    // needing its own copy of the useRef/useEffect/.cache() dance.
    if (renderedShapeElement && shape.innerShadow?.enabled && INNER_SHADOW_WRAPPABLE_TYPES.has(shape.type)) {
      return <InnerShadowWrapper key={shape.id} shape={shape}>{renderedShapeElement}</InnerShadowWrapper>;
    }
    return renderedShapeElement;
  }
};

// ============================================================================
// SVG DEFINITIONS HELPERS
// ============================================================================

export const getSVGDefinitions = (figures) => {
  const gradientDefs = figures
    .map(shape => GradientUtils.getSVGGradient(shape))
    .filter(Boolean);

  const arrowMarkers = figures
    .filter(s => s.type === 'arrow')
    .map(shape => ({
      id: `arrow-${shape.id}`,
      pointerLength: shape.pointerLength || 10,
      pointerWidth: shape.pointerWidth || 10,
      fill: shape.fill || shapeColors.fallbackFill
    }));

  return { gradientDefs, arrowMarkers };
};

// ============================================================================
// KONVA SHAPE POSITION HELPERS
// ============================================================================

export const recalculateShapePositions = (figures, oldWidth, oldHeight, newWidth, newHeight, anchor) => {
  // Calculate the delta (difference in canvas size)
  const deltaX = newWidth - oldWidth;
  const deltaY = newHeight - oldHeight;

  // Determine if shapes should shift based on anchor
  const shouldShiftX = anchor && (
    anchor === 'top-left' ||
    anchor === 'middle-left' ||
    anchor === 'bottom-left'
  );

  const shouldShiftY = anchor && (
    anchor === 'top-left' ||
    anchor === 'top-center' ||
    anchor === 'top-right'
  );

  // If anchor doesn't require shifting, return unchanged layers
  if (!shouldShiftX && !shouldShiftY) {
    return figures;
  }

  // Deep clone and update layers
  return figures.map(figure => {
    const updatedShape = { ...figure };

    // For arrows/lines with points array - shift points directly (no x,y shift needed)
    if (figure.points && Array.isArray(figure.points)) {
      updatedShape.points = figure.points.map((point, idx) =>
        idx % 2 === 0 ? point + (shouldShiftX ? deltaX : 0) : point + (shouldShiftY ? deltaY : 0)
      );
      // Don't shift x,y for arrows/lines since points are absolute
    } else {
      // For other shapes, update x and y positions
      updatedShape.x = figure.x + (shouldShiftX ? deltaX : 0);
      updatedShape.y = figure.y + (shouldShiftY ? deltaY : 0);
    }

    return updatedShape;
  });
};