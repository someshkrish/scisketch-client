import React from 'react';
import { Image } from 'react-konva';
import useImage from 'use-image';

const CanvasBackgroundImage = ({ url, width, height, x, y }) => {
  const [image] = useImage(url, 'anonymous');
  if (!image) return null;

  return (
    <Image
      image={image}
      width={width}
      height={height}
      x={x}
      y={y}
      listening={false}
      name="export-ignore-but-maybe-not"
    />
  );
};

export default CanvasBackgroundImage;