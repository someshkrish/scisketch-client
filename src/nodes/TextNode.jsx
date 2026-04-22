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
  align = 'left',
  properties,
  onClick,
  id
}) => {
  const fillColor = properties?.fillColor || 'transparent';
  const borderColor = properties?.borderColor || 'transparent';
  const borderWidth = properties?.borderWidth || 0;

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
        height={fontSize * 1.4 + 20} // Approximate height based on line height and padding
        fill={fillColor}
        stroke={borderColor}
        strokeWidth={borderWidth}
      />
      <Text
        text={text}
        width={width}
        fontSize={fontSize}
        fill={fill}
        fontStyle={fontStyle}
        align={align}
        padding={10}
        lineHeight={1.4}
      />
    </Group>
  );
};

export default TextNode;
