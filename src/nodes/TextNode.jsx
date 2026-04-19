import React from 'react';
import { Text } from 'react-konva';

/**
 * TextNode
 * 
 * Standard text component for poster content (captions, body text).
 */
const TextNode = ({ 
  text, 
  x = 0, 
  y = 0, 
  width, 
  fontSize = 14, 
  fill = '#334155',
  fontStyle = 'normal',
  align = 'left'
}) => {
  return (
    <Text
      text={text}
      x={x}
      y={y}
      width={width}
      fontSize={fontSize}
      fill={fill}
      fontStyle={fontStyle}
      align={align}
      padding={10}
      lineHeight={1.4}
    />
  );
};

export default TextNode;
