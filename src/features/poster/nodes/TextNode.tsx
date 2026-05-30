import React from 'react';
import { Text, Group, Rect } from 'react-konva';
import { brand } from '@/theme/colors';

interface TextFlavor {
  fontFamily: string;
  fontSize: number;
  fontWeight: string;
  textColor: string;
  textAlign: "left" | "center" | "right" | "justify";
  verticalAlign: "top" | "middle" | "bottom";
  lineHeight: number;
  placeholder: string;
}

/**
 * TextNode
 * 
 * Standard text component for poster content (captions, body text).
 */
const TEXT_FLAVORS: Record<string, TextFlavor> = {
  header: {
    fontFamily: 'Roboto',
    fontSize: 48,
    fontWeight: 'bold',
    textColor: '#ffffff',
    textAlign: 'center',
    verticalAlign: 'middle',
    lineHeight: 1,
    placeholder: 'HEADER',
  },
  text: {
    fontFamily: 'Roboto',
    fontSize: 30,
    fontWeight: 'bold',
    textColor: brand.primary,
    textAlign: 'left',
    verticalAlign: 'top',
    lineHeight: 1.15,
    placeholder: 'Double click to add text',
  },
  caption: {
    fontFamily: 'Roboto',
    fontSize: 24,
    fontWeight: 'bold',
    textColor: brand.primary,
    textAlign: 'left',
    verticalAlign: 'top',
    lineHeight: 1,
    placeholder: 'Double click to add text',
  },
};

interface TextNodeProps {
  text?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  fontSize?: number;
  fill?: string;
  textColor?: string;
  backgroundFill?: string;
  fontWeight?: string;
  fontFamily?: string;
  textAlign?: "left" | "center" | "right" | "justify";
  verticalAlign?: "top" | "middle" | "bottom";
  lineHeight?: number;
  fontStyle?: string;
  textDecoration?: string;
  isSelected?: boolean;
  isEditing?: boolean;
  subType?: string;
  onClick?: (e: any) => void;
  onUpdateText?: (text: string) => void;
  onStartEdit?: () => void;
  paddingLeft?: number;
  paddingRight?: number;
  paddingTop?: number;
  paddingBottom?: number;
  zoom?: number;
  id?: string;
  isExporting?: boolean;
}

const TextNode: React.FC<TextNodeProps> = ({
  text,
  x = 0,
  y = 0,
  width,
  height,
  fontSize,
  fill = undefined,
  textColor = undefined,
  backgroundFill = undefined,
  fontWeight = undefined,
  fontFamily = undefined,
  textAlign = undefined,
  verticalAlign = undefined,
  lineHeight = undefined,
  fontStyle = undefined,
  textDecoration = undefined,
  isSelected = false,
  isEditing = false,
  subType = 'text',
  onClick = undefined,
  onUpdateText = undefined,
  onStartEdit = undefined,
  paddingLeft = 10,
  paddingRight = 10,
  paddingTop = 10,
  paddingBottom = 10,
  zoom = 100,
  id = undefined,
  isExporting = false,
}) => {
  const safeWidth = Math.max(1, width || 0);
  const safeHeight = Math.max(1, height || 0);
  const safeZoom = Math.max(0.1, zoom || 100);
  const invScale = 1 / (safeZoom / 100);
  const flavor = TEXT_FLAVORS[subType] || TEXT_FLAVORS.text;
  const normalizedText = typeof text === 'string' ? text : '';
  const isEmpty = normalizedText.trim().length === 0;
  
  // Placeholder logic: Don't show placeholder while actively editing or exporting
  const placeholderText = flavor.placeholder;
  const shouldShowPlaceholder = isEmpty && !isEditing && !isExporting;
  const actualText = shouldShowPlaceholder ? placeholderText : (isExporting && isEmpty ? '' : normalizedText);
  
  const actualFontFamily = fontFamily || flavor.fontFamily;
  
  // Use world-space font size so it zooms with the canvas
  const baseFontSize = fontSize || flavor.fontSize;
  const actualFontSize = isEmpty ? Math.min(baseFontSize, 18) : baseFontSize;
  
  const actualTextColor = shouldShowPlaceholder
    ? '#A0AEC0' // Subtle grey for placeholders
    : (textColor || fill || flavor.textColor);
    
  const actualAlign = textAlign || flavor.textAlign;
  const actualVerticalAlign = verticalAlign || flavor.verticalAlign;
  const actualLineHeight = lineHeight || flavor.lineHeight;
  const actualBackgroundFill =
    backgroundFill === 'transparent' || backgroundFill === undefined
      ? null
      : backgroundFill;
  
  const placeholderInset = 2; // Fixed inset in world coordinates

  // Compute font style for Konva (handles bold and italic)
  const isBold = fontWeight === 'bold' || (isEmpty ? false : (!fontWeight && flavor.fontWeight === 'bold'));
  const isItalic = fontStyle === 'italic';
  const konvaFontStyle = [
    isItalic ? 'italic' : '',
    isBold ? 'bold' : ''
  ].join(' ').trim() || 'normal';

  const konvaTextDecoration = textDecoration || 'none';

  const handleEdit = (e) => {
    e.cancelBubble = true;
    if (onStartEdit) {
      onStartEdit();
    }
  };

  return (
    <Group
      id={id}
      x={x}
      y={y}
      onClick={onClick}
      onDblClick={handleEdit}
      onDblTap={handleEdit}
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
        width={safeWidth}
        height={safeHeight}
        fill="rgba(0,0,0,0.001)"
      />
      {actualBackgroundFill && (
        <Rect
          width={safeWidth}
          height={safeHeight}
          fill={actualBackgroundFill}
          cornerRadius={4}
          listening={false}
        />
      )}
      {isEmpty && !isExporting && (
        <Rect
          x={placeholderInset}
          y={placeholderInset}
          width={Math.max(0, safeWidth - placeholderInset * 2)}
          height={Math.max(0, safeHeight - placeholderInset * 2)}
          stroke={brand.border}
          strokeWidth={1 * invScale}
          dash={[5 * invScale, 4 * invScale]}
          cornerRadius={4}
          listening={false}
        />
      )}
      {isSelected && !isExporting && (
        <Rect
          width={safeWidth}
          height={safeHeight}
          stroke={brand.slideActive}
          strokeWidth={1 * invScale}
          cornerRadius={4}
          listening={false}
        />
      )}
      <Text
        text={actualText}
        width={Math.max(0, safeWidth - paddingLeft - paddingRight)}
        height={Math.max(0, safeHeight - paddingTop - paddingBottom)}
        x={paddingLeft}
        y={paddingTop}
        fontSize={actualFontSize}
        fill={actualTextColor}
        fontStyle={konvaFontStyle}
        textDecoration={konvaTextDecoration}
        fontFamily={actualFontFamily}
        align={actualAlign}
        verticalAlign={actualVerticalAlign}
        lineHeight={actualLineHeight}
        visible={!isEditing}
      />
    </Group>
  );
};

export default TextNode;
