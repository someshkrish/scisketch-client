import React from 'react';
import { Group, Rect, Image, Text } from 'react-konva';
import useImage from 'use-image';

interface ImageNodeProps {
  url?: string;
  width: number;
  height: number;
  x?: number;
  y?: number;
}

const ImageNode: React.FC<ImageNodeProps> = ({ url, width, height, x = 0, y = 0 }) => {
  const [img] = useImage(url || '');

  return (
    <Group x={x} y={y}>
      {/* Background Rectangle */}
      <Rect
        width={width}
        height={height}
        fill="#f8fafc"
        stroke="#cbd5e1"
        strokeWidth={1}
        dash={[4, 4]}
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
