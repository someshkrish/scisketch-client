import React from 'react';
import { Circle, Group, Rect, Image, Text, Path } from 'react-konva';
import useImage from 'use-image';
import { brand } from '../theme/colors';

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
  onUpdateProperties?: (props: any) => void;
  onAttachCaption?: () => void;
  hasCaption?: boolean;
  onClick?: (e: any) => void;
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
  onAttachCaption,
  hasCaption,
  onClick 
}) => {
  const [img] = useImage(url || '');
  const invScale = 1 / (zoom / 100);
  const hasImage = Boolean(url && img);
  const isEmpty = !url;

  const borderColor = isSelected ? 'transparent' : brand.border;
  // Outer boundary is now zoom-aware and dotted
  const borderWidth = isSelected ? 0 : 1 * invScale; 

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

      {/* Image Area */}
      <Group>
        {isEmpty && (
            <Group 
              onClick={(e) => {
                e.cancelBubble = true;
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
        {hasImage && (
            <Image
                image={img}
                width={width}
                height={height}
                cornerRadius={4 * invScale}
            />
        )}
      </Group>

      {/* Add Caption Quick Button (visible if not hasCaption and selected) */}
      {isSelected && !hasCaption && (
          <Group 
            x={width - 30 * invScale} 
            y={5 * invScale}
            onClick={(e) => {
                e.cancelBubble = true;
                onAttachCaption?.();
            }}
          >
              <Circle
                  radius={10 * invScale}
                  fill={brand.primary}
              />
              <Text
                  text="C"
                  x={-5 * invScale}
                  y={-5 * invScale}
                  fontSize={10 * invScale}
                  fill="white"
                  fontStyle="bold"
              />
          </Group>
      )}
    </Group>
  );
};

export default ImageNode;
