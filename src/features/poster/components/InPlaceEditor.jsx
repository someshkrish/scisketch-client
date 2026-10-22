import React, { useEffect, useRef } from 'react';
import { Html } from 'react-konva-utils';
import { Group } from 'react-konva';

const InPlaceEditor = ({ 
    initialText, 
    x, y, rotation = 0, scaleX = 1, scaleY = 1, width, height,
    fontSize, fontFamily, fontWeight, fontStyle, textDecoration,
    textAlign, verticalAlign, lineHeight, textColor, backgroundFill,
    paddingLeft = 10, paddingRight = 10, paddingTop = 10, paddingBottom = 10,
    onSave, onCancel 
}) => {
    const safeX = x || 0;
    const safeY = y || 0;
    const safeWidth = Math.max(1, width || 0);
    const safeHeight = Math.max(1, height || 0);
    const textareaRef = useRef(null);

    useEffect(() => {
        // Ensure the editor gets focus when mounted
        const timer = setTimeout(() => {
            if (textareaRef.current) {
                const textarea = textareaRef.current;
                // Force focus
                textarea.focus();
                // Always select all text on open as requested
                textarea.select();
            }
        }, 10); // Low delay to prevent flicker

        return () => clearTimeout(timer);
    }, [initialText]);

    const handleKeyDown = (e) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            onCancel();
        }
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            onSave(textareaRef.current.value);
        }
    };

    const handleBlur = (e) => {
        if (textareaRef.current) {
            onSave(textareaRef.current.value);
        }
    };

    return (
        <Group x={safeX} y={safeY} rotation={rotation} scaleX={scaleX} scaleY={scaleY}>
            <Html 
                divProps={{ style: { pointerEvents: 'none' } }}
                transform={true}
            >
                <div style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: safeWidth + 'px',
                    height: safeHeight + 'px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: verticalAlign === 'middle' ? 'center' : verticalAlign === 'bottom' ? 'flex-end' : 'flex-start',
                    pointerEvents: 'none',
                    zIndex: 10000,
                    overflow: 'hidden',
                    boxSizing: 'border-box'
                }}>
                    <textarea
                        ref={textareaRef}
                        autoFocus
                        defaultValue={initialText}
                        style={{
                            width: '100%',
                            height: safeHeight + 'px',
                            minHeight: fontSize * (lineHeight || 1.2) + 'px',
                            fontSize: fontSize + 'px',
                            fontFamily: fontFamily,
                            fontWeight: fontWeight,
                            fontStyle: fontStyle,
                            textDecoration: textDecoration,
                            textAlign: textAlign,
                            lineHeight: lineHeight,
                            color: textColor,
                            background: 'transparent',
                            backgroundColor: 'transparent',
                            border: 'none',
                            outline: 'none',
                            paddingTop: paddingTop + 'px',
                            paddingRight: paddingRight + 'px',
                            paddingBottom: paddingBottom + 'px',
                            paddingLeft: paddingLeft + 'px',
                            margin: 0,
                            resize: 'none',
                            overflow: 'hidden',
                            whiteSpace: 'pre-wrap',
                            wordBreak: 'break-word',
                            pointerEvents: 'auto',
                            boxSizing: 'border-box',
                            boxShadow: 'none',
                            appearance: 'none',
                            WebkitAppearance: 'none'
                        }}
                        onMouseDown={(e) => e.stopPropagation()}
                        onMouseUp={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={handleKeyDown}
                        onBlur={handleBlur}
                        spellCheck={false}
                    />
                </div>
            </Html>
        </Group>
    );
};

export default InPlaceEditor;
