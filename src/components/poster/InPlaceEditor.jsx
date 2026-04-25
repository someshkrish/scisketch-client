import React, { useEffect, useRef } from 'react';
import { Html } from 'react-konva-utils';

const InPlaceEditor = ({ 
    initialText, 
    x, y, width, height, 
    fontSize, fontFamily, fontWeight, fontStyle, textDecoration,
    textAlign, verticalAlign, lineHeight, textColor, backgroundFill,
    onSave, onCancel 
}) => {
    const textareaRef = useRef(null);

    useEffect(() => {
        // Ensure the editor gets focus when mounted
        const timer = setTimeout(() => {
            if (textareaRef.current) {
                const textarea = textareaRef.current;
                // Force focus
                textarea.focus();
                // Select all text if it's a placeholder-like value, otherwise put cursor at end
                if (initialText === "HEADER" || initialText === "Header" || initialText === "") {
                    textarea.select();
                } else {
                    textarea.setSelectionRange(initialText.length, initialText.length);
                }
            }
        }, 100); // 100ms is safer for most browsers to ensure DOM transition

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
        // If we click outside, save.
        // We check relatedTarget to make sure we're not just switching focus within the editor
        if (textareaRef.current) {
            onSave(textareaRef.current.value);
        }
    };

    const padding = 10;

    return (
        <Html divProps={{ style: { pointerEvents: 'none' } }}>
            <div style={{
                position: 'absolute',
                top: y + 'px',
                left: x + 'px',
                width: width + 'px',
                height: height + 'px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: verticalAlign === 'middle' ? 'center' : verticalAlign === 'bottom' ? 'flex-end' : 'flex-start',
                pointerEvents: 'none',
                zIndex: 10000
            }}>
                <textarea
                    ref={textareaRef}
                    autoFocus
                    defaultValue={initialText}
                    style={{
                        width: '100%',
                        height: 'auto',
                        fontSize: fontSize + 'px',
                        fontFamily: fontFamily,
                        fontWeight: fontWeight,
                        fontStyle: fontStyle,
                        textDecoration: textDecoration,
                        textAlign: textAlign,
                        lineHeight: lineHeight,
                        color: textColor,
                        backgroundColor: backgroundFill || 'transparent',
                        border: 'none',
                        outline: 'none',
                        padding: padding + 'px',
                        margin: 0,
                        overflow: 'hidden',
                        resize: 'none',
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                        pointerEvents: 'auto',
                        boxShadow: 'none',
                        appearance: 'none',
                        WebkitAppearance: 'none'
                    }}
                    onKeyDown={handleKeyDown}
                    onBlur={handleBlur}
                    rows={1}
                    spellCheck={false}
                    onInput={(e) => {
                        e.target.style.height = 'auto';
                        e.target.style.height = e.target.scrollHeight + 'px';
                    }}
                />
            </div>
        </Html>
    );
};

export default InPlaceEditor;
