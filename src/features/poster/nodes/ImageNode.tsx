import React from 'react';
import { Circle, Group, Rect, Image, Text, Path } from 'react-konva';
import { Html } from 'react-konva-utils';
import useImage from 'use-image';
import { brand } from '@/theme/colors';

interface ImageNodeProps {
  id: string;
  url?: string;
  width: number;
  height: number;
  x?: number;
  y?: number;
  isSelected?: boolean;
  zoom?: number;
  fillColor?: string;
  imageScale?: number;
  imageOffsetX?: number;
  imageOffsetY?: number;
  objectFit?: 'fill' | 'contain' | 'cover';
  onUpdateProperties?: (props: any) => void;
  onAttachCaption?: () => void;
  /**
   * Called when the empty frame is clicked, with the click position (screen px) and this frame's
   * layout size. When provided it replaces the plain file chooser: the poster shows the Add-image
   * menu (From illustration / From graph / Upload from device).
   */
  onRequestAddImage?: (info: { anchor: { x: number; y: number }; widthPx: number; heightPx: number }) => void;
  hasCaption?: boolean;
  onClick?: (e: any) => void;
  isExporting?: boolean;
}

const ImageNode: React.FC<ImageNodeProps> = ({
  id,
  url,
  width,
  height,
  x = 0,
  y = 0,
  isSelected,
  zoom = 100,
  fillColor,
  imageScale = 1,
  imageOffsetX = 0,
  imageOffsetY = 0,
  objectFit = 'fill',
  onUpdateProperties,
  onAttachCaption,
  onRequestAddImage,
  hasCaption,
  onClick,
  isExporting = false
}) => {
  const [img] = useImage(url || '', 'anonymous');
  const [showTooltip, setShowTooltip] = React.useState(false);
  const invScale = 1 / (zoom / 100);
  const hasImage = Boolean(url && img);
  const isEmpty = !url;
  const showBorder = isEmpty && !isSelected;
  const selectedBorderColor = isSelected ? brand.slideActive : 'transparent';

  const borderColor = showBorder && !isExporting ? brand.border : 'transparent';
  // Outer boundary is now zoom-aware and dotted
  const borderWidth = showBorder && !isExporting ? 1 * invScale : 0;

  return (
    <Group
      id={id}
      x={x} y={y}
      onClick={onClick}
      onMouseEnter={(e) => {
        const container = e.target.getStage().container();
        container.style.cursor = 'pointer';
      }}
      onMouseLeave={(e) => {
        const container = e.target.getStage().container();
        container.style.cursor = 'default';
      }}
    >
      <Rect
        width={width}
        height={height}
        fill="rgba(0,0,0,0.001)"
      />
      {/* Outer Boundary - Dotted and Background Fill */}
      <Rect
        width={width}
        height={height}
        fill={fillColor || 'transparent'}
        stroke={borderColor}
        strokeWidth={borderWidth}
        dash={isSelected ? undefined : [5 * invScale, 4 * invScale]}
        cornerRadius={4 * invScale}
      />
      {isSelected && !isExporting && (
        <Rect
          width={width}
          height={height}
          fill="transparent"
          stroke={selectedBorderColor}
          strokeWidth={1 * invScale}
          cornerRadius={4 * invScale}
          listening={false}
        />
      )}

      {/* Image Area with Clipping */}
      <Group clipX={0} clipY={0} clipWidth={width} clipHeight={height}>
        {isEmpty && !isExporting && (
          <Group
            onClick={(e) => {
              e.cancelBubble = true;
              if (onRequestAddImage) {
                const evt = e.evt as MouseEvent;
                onRequestAddImage({ anchor: { x: evt.clientX, y: evt.clientY }, widthPx: width, heightPx: height });
                return;
              }
              const input = document.createElement('input');
              input.type = 'file';
              input.accept = 'image/*';
              input.onchange = (e) => {
                const file = (e.target as HTMLInputElement).files?.[0];
                if (file) {
                  const reader = new FileReader();
                  reader.onload = (re) => {
                    onUpdateProperties?.({ url: re.target?.result });
                  };
                  reader.readAsDataURL(file);
                }
              };
              input.click();
            }}
            onMouseEnter={(e) => {
              const container = e.target.getStage()?.container();
              if (container) container.style.cursor = 'pointer';
            }}
            onMouseLeave={(e) => {
              const container = e.target.getStage()?.container();
              if (container) container.style.cursor = 'default';
            }}
          >
            {/* Centered Circle and Icon - stays same size irrespective of zoom level */}
            <Circle
              x={width / 2}
              y={height / 2 - 12 * invScale}
              radius={18 * invScale}
              fill="#f3f4f6"
              listening={true}
            />
            <Path
              x={width / 2 - 10 * invScale}
              y={height / 2 - 12 * invScale - 9 * invScale}
              data="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V5h14v14zm-5-7l-3 3.72L9 13l-3 4h12l-4-5z"
              fill="#5e6b75"
              scaleX={0.85 * invScale}
              scaleY={0.85 * invScale}
              listening={false}
            />
            <Text
              text="Add image"
              x={0}
              y={height / 2 + 15 * invScale}
              width={width}
              align="center"
              fontSize={13 * invScale}
              fontFamily="Roboto"
              fill="#5e6b75"
              listening={false}
            />
          </Group>
        )}
        {hasImage && (() => {
          const imgW = img.width;
          const imgH = img.height;
          
          let drawW = width;
          let drawH = height;
          let drawX = 0;
          let drawY = 0;

          if (objectFit === 'contain') {
            const ratio = Math.min(width / imgW, height / imgH);
            drawW = imgW * ratio;
            drawH = imgH * ratio;
            drawX = (width - drawW) / 2;
            drawY = (height - drawH) / 2;
          } else if (objectFit === 'cover') {
            const ratio = Math.max(width / imgW, height / imgH);
            drawW = imgW * ratio;
            drawH = imgH * ratio;
            drawX = (width - drawW) / 2;
            drawY = (height - drawH) / 2;
          }

          // Apply scale and offsets
          const finalW = drawW * imageScale;
          const finalH = drawH * imageScale;
          const finalX = drawX + imageOffsetX * invScale + (drawW - finalW) / 2;
          const finalY = drawY + imageOffsetY * invScale + (drawH - finalH) / 2;

          return (
            <Image
              image={img}
              x={finalX}
              y={finalY}
              width={finalW}
              height={finalH}
              cornerRadius={4 * invScale}
            />
          );
        })()}
      </Group>

      {/* Add Caption Quick Button (visible if not hasCaption and selected) */}
      {isSelected && !hasCaption && (
        <Group
          x={width - 25 * invScale}
          y={25 * invScale}
          onClick={(e) => {
            e.cancelBubble = true;
            onAttachCaption?.();
          }}
          onMouseEnter={(e) => {
            const container = e.target.getStage()?.container();
            if (container) container.style.cursor = 'pointer';
            setShowTooltip(true);
          }}
          onMouseLeave={(e) => {
            const container = e.target.getStage()?.container();
            if (container) container.style.cursor = 'default';
            setShowTooltip(false);
          }}
        >
          {/* Modern Button Design */}
          <Circle
            radius={14 * invScale}
            fill="white"
            stroke="#e5e7eb"
            strokeWidth={1 * invScale}
            shadowBlur={6 * invScale}
            shadowColor="rgba(0,0,0,0.1)"
            shadowOffset={{ x: 0, y: 2 * invScale }}
          />
          <Path
            data="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zM7 15h3v2H7v-2zm7 0h3v2h-3v-2zm-7-4h10v2H7v-2z"
            fill={brand.primary}
            scaleX={0.6 * invScale}
            scaleY={0.6 * invScale}
            x={-7 * invScale}
            y={-7 * invScale}
          />

          {/* High-priority Tooltip using Html (renders above canvas) */}
          {showTooltip && (
            <Html
              divProps={{
                style: {
                  pointerEvents: 'none',
                  position: 'absolute',
                  transform: `translate(-50%, -100%) translateY(${-20 * invScale}px)`,
                  whiteSpace: 'nowrap',
                  zIndex: 9999
                }
              }}
            >
              <div style={{
                backgroundColor: '#1e293b',
                color: 'white',
                padding: '4px 8px',
                borderRadius: '4px',
                fontSize: `${11 * invScale}px`,
                fontWeight: '600',
                boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
                position: 'relative'
              }}>
                Add Caption
                <div style={{
                  position: 'absolute',
                  bottom: '-4px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  width: '0',
                  height: '0',
                  borderLeft: '4px solid transparent',
                  borderRight: '4px solid transparent',
                  borderTop: '4px solid #1e293b'
                }} />
              </div>
            </Html>
          )}
        </Group>
      )}
    </Group>
  );
};

export default ImageNode;
