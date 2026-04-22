import React from 'react';
import { Group, Rect, Image, Text } from 'react-konva';
import useImage from 'use-image';

interface ImageNodeProps {
  url?: string;
  width: number;
  height: number;
  x?: number;
  y?: number;
  properties?: any;
  id?: string;
  onClick?: (e: any) => void;
}

const ImageNode: React.FC<ImageNodeProps> = ({ url, width, height, x = 0, y = 0, properties, id, onClick }) => {
  const [img] = useImage(url || '');

  const fillColor = properties?.fillColor || "#f8fafc";
  const borderColor = properties?.borderColor || "#cbd5e1";
  const borderWidth = properties?.borderWidth ?? 1;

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
      {/* Background Rectangle */}
      <Rect
        width={width}
        height={height}
        fill={fillColor}
        stroke={borderColor}
        strokeWidth={borderWidth}
        dash={(!properties?.borderColor && borderWidth === 1) ? [4, 4] : undefined}
      />

      {/* Placeholder "+" Icon if no image */}
      {!url && (
        <Group>
           <Text
            text="+"
            fontSize={32}
            width={width}
            height={height}
            align="center"
            verticalAlign="middle"
            fill="#94a3b8"
          />
        </Group>
      )}

      {/* Render Image if URL exists and loaded */}
      {url && img && (
        <Image
          image={img}
          width={width}
          height={height}
          shadowBlur={5}
          shadowOpacity={0.1}
        />
      )}
    </Group>
  );
};

export default ImageNode;
