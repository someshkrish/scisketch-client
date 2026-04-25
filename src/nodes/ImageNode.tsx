import React from 'react';
import { Circle, Group, Rect, Image, Text } from 'react-konva';
import useImage from 'use-image';
import { brand } from '../theme/colors';
import TextNode from './TextNode';

interface ImageNodeProps {
  id: string;
  url?: string;
  width: number;
  height: number;
  x?: number;
  y?: number;
  isSelected?: boolean;
  zoom?: number;
  onUpdateProperties?: (props: any) => void;
  onAttachCaption?: () => void;
  hasCaption?: boolean;
  captionText?: string;
  onUpdateCaption?: (text: string) => void;
  captionSpacingTop?: number;
  captionProperties?: Record<string, any>;
  captionSelected?: boolean;
  captionEditing?: boolean;
  onStartEditCaption?: () => void;
  onCaptionClick?: (e: any) => void;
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
  onAttachCaption,
  hasCaption,
  captionText,
  captionSpacingTop = 0,
  captionProperties,
  captionSelected,
  captionEditing,
  onStartEditCaption,
  onCaptionClick,
  onUpdateCaption,
  onClick 
}) => {
  const [img] = useImage(url || '');
  const invScale = 1 / (zoom / 100);
  const hasImage = Boolean(url && img);
  const isEmpty = !url;

  const fillColor = "#fbfcfa";
  const borderColor = isSelected ? brand.primary : brand.border;
  const borderWidth = isSelected ? 2 * invScale : 1.25 * invScale;

  const captionHeight = 42 * invScale;
  const imageAreaHeight = hasCaption
    ? Math.max(1, height - captionHeight - captionSpacingTop)
    : height;
  const placeholderInset = 8 * invScale;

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
      {/* Background/Border */}
      <Rect
        width={width}
        height={height}
        fill={fillColor}
        stroke={isSelected ? borderColor : undefined}
        strokeWidth={isSelected ? borderWidth : 0}
        cornerRadius={4}
      />

      {/* Image Area */}
      <Group>
        {isEmpty && (
          <>
            <Rect
              x={placeholderInset}
              y={placeholderInset}
              width={Math.max(0, width - placeholderInset * 2)}
              height={Math.max(0, imageAreaHeight - placeholderInset * 2)}
              stroke={brand.border}
              strokeWidth={1.5 * invScale}
              dash={[8 * invScale, 6 * invScale]}
              cornerRadius={4 * invScale}
              listening={false}
            />
            <Circle
              x={width / 2}
              y={Math.max(42 * invScale, imageAreaHeight / 2 - 18 * invScale)}
              radius={28 * invScale}
              fill="#F1F4EF"
              listening={false}
            />
            <Text
              text="+"
              x={0}
              y={Math.max(16 * invScale, imageAreaHeight / 2 - 42 * invScale)}
              width={width}
              align="center"
              fontSize={28 * invScale}
              fontStyle="bold"
              fill="#647067"
              listening={false}
            />
            <Text
              text="Add image"
              x={0}
              y={Math.max(70 * invScale, imageAreaHeight / 2 + 16 * invScale)}
              width={width}
              align="center"
              fontSize={12 * invScale}
              fontFamily="Roboto"
              fill="#647067"
              listening={false}
            />
          </>
        )}
        {hasImage && (
            <Image
                image={img}
                width={width}
                height={imageAreaHeight}
                cornerRadius={[4, 4, hasCaption ? 0 : 4, hasCaption ? 0 : 4]}
            />
        )}
      </Group>

      {/* Caption Area */}
      {hasCaption && (
        <Group y={imageAreaHeight + captionSpacingTop}>
          <TextNode
            id={`${id}-caption`}
            subType="caption"
            x={0}
            y={0}
            width={width}
            height={captionHeight}
            text={captionText}
            fontSize={captionProperties?.fontSize}
            fontWeight={captionProperties?.fontWeight}
            fontFamily={captionProperties?.fontFamily}
            textColor={captionProperties?.textColor}
            backgroundFill={captionProperties?.fill}
            textAlign={captionProperties?.textAlign}
            verticalAlign={captionProperties?.verticalAlign}
            lineHeight={captionProperties?.lineHeight}
            onUpdateText={onUpdateCaption}
            onStartEdit={onStartEditCaption}
            isSelected={captionSelected}
            isEditing={captionEditing}
            onClick={(e) => {
              e.cancelBubble = true;
              onCaptionClick?.(e);
            }}
            zoom={zoom}
          />
        </Group>
      )}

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
