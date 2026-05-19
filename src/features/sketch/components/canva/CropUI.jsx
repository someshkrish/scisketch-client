import React, { useRef, useEffect, useState, forwardRef, useImperativeHandle } from "react";
import { Rect, Transformer, Group, Line } from "react-konva";

export const CropUI = forwardRef(({ shape, stageRef, onApply }, ref) => {
    const trRef = useRef();
    const rectRef = useRef();

    const imgX = shape.transform?.x ?? shape.x ?? 0;
    const imgY = shape.transform?.y ?? shape.y ?? 0;
    const imgW = shape.width || 100;
    const imgH = shape.height || 100;

    const [box, setBox] = useState(() => ({
        x: imgX,
        y: imgY,
        width: imgW,
        height: imgH,
        rotation: shape.rotation || 0
    }));

    useEffect(() => {
        if (trRef.current && rectRef.current) {
            trRef.current.nodes([rectRef.current]);
            trRef.current.getLayer().batchDraw();
        }
    }, []);

    const clampBox = (b) => ({
        ...b,
        x: Math.max(imgX, Math.min(b.x, imgX + imgW - 10)),
        y: Math.max(imgY, Math.min(b.y, imgY + imgH - 10)),
        width: Math.max(10, Math.min(b.width, imgX + imgW - Math.max(imgX, b.x))),
        height: Math.max(10, Math.min(b.height, imgY + imgH - Math.max(imgY, b.y))),
    });

    const handleTransform = () => {
        const node = rectRef.current;
        if (!node) return;
        const newBox = clampBox({
            x: node.x(),
            y: node.y(),
            width: Math.max(10, node.width() * node.scaleX()),
            height: Math.max(10, node.height() * node.scaleY()),
            rotation: node.rotation()
        });
        setBox(newBox);
        node.setAttrs({ x: newBox.x, y: newBox.y, width: newBox.width, height: newBox.height });
        node.scaleX(1);
        node.scaleY(1);
    };

    const handleDragMove = () => {
        const node = rectRef.current;
        if (!node) return;
        const clamped = clampBox({
            x: node.x(),
            y: node.y(),
            width: box.width,
            height: box.height,
            rotation: box.rotation,
        });
        node.setAttrs({ x: clamped.x, y: clamped.y });
        setBox(prev => ({ ...prev, x: clamped.x, y: clamped.y }));
    };

    useImperativeHandle(ref, () => ({
        applyCrop: () => {
            const konvaNode = stageRef.current?.findOne('#' + shape.id);
            const img = konvaNode && typeof konvaNode.image === 'function' ? konvaNode.image() : null;
            const naturalW = img ? (img.naturalWidth || img.width) : imgW;
            const naturalH = img ? (img.naturalHeight || img.height) : imgH;

            const prevCrop = shape.crop || { x: 0, y: 0, width: naturalW, height: naturalH };

            const scaleX = prevCrop.width / imgW;
            const scaleY = prevCrop.height / imgH;

            const localX = box.x - imgX;
            const localY = box.y - imgY;

            const finalCrop = {
                x: Math.max(0, prevCrop.x + localX * scaleX),
                y: Math.max(0, prevCrop.y + localY * scaleY),
                width: Math.max(1, box.width * scaleX),
                height: Math.max(1, box.height * scaleY),
            };

            onApply({
                crop: finalCrop,
                x: box.x,
                y: box.y,
                width: box.width,
                height: box.height
            });
        }
    }));

    const stage = stageRef.current;
    const scale = stage ? stage.scaleX() : 1;
    const sw = 2 / scale;

    // Dark overlay rects: top, bottom, left, right — surrounds the crop box
    const overlayProps = { fill: 'rgba(0,0,0,0.5)', listening: false };

    return (
        <Group>
            {/* Dark overlay: top */}
            <Rect {...overlayProps} x={imgX} y={imgY} width={imgW} height={Math.max(0, box.y - imgY)} />
            {/* Dark overlay: bottom */}
            <Rect {...overlayProps} x={imgX} y={box.y + box.height} width={imgW} height={Math.max(0, imgY + imgH - (box.y + box.height))} />
            {/* Dark overlay: left */}
            <Rect {...overlayProps} x={imgX} y={box.y} width={Math.max(0, box.x - imgX)} height={box.height} />
            {/* Dark overlay: right */}
            <Rect {...overlayProps} x={box.x + box.width} y={box.y} width={Math.max(0, imgX + imgW - (box.x + box.width))} height={box.height} />

            {/* Crop box */}
            <Rect
                ref={rectRef}
                x={box.x}
                y={box.y}
                width={box.width}
                height={box.height}
                rotation={box.rotation}
                fill="transparent"
                stroke="#ffffff"
                strokeWidth={sw}
                dash={[6 / scale, 4 / scale]}
                draggable
                onDragMove={handleDragMove}
                onTransformEnd={handleTransform}
            />

            {/* Rule-of-thirds grid */}
            {[1, 2].map(i => (
                <React.Fragment key={i}>
                    <Line points={[box.x + (box.width * i) / 3, box.y, box.x + (box.width * i) / 3, box.y + box.height]}
                        stroke="rgba(255,255,255,0.4)" strokeWidth={sw} listening={false} />
                    <Line points={[box.x, box.y + (box.height * i) / 3, box.x + box.width, box.y + (box.height * i) / 3]}
                        stroke="rgba(255,255,255,0.4)" strokeWidth={sw} listening={false} />
                </React.Fragment>
            ))}

            <Transformer
                ref={trRef}
                rotateEnabled={false}
                keepRatio={false}
                ignoreStroke={true}
                borderStroke="#ffffff"
                borderStrokeWidth={sw}
                anchorFill="#ffffff"
                anchorStroke="#4F46E5"
                anchorSize={10 / scale}
                boundBoxFunc={(oldBox, newBox) => {
                    // Constrain to image bounds
                    const x = Math.max(imgX, newBox.x);
                    const y = Math.max(imgY, newBox.y);
                    const maxW = imgX + imgW - x;
                    const maxH = imgY + imgH - y;
                    const w = Math.max(10, Math.min(newBox.width, maxW));
                    const h = Math.max(10, Math.min(newBox.height, maxH));
                    return { x, y, width: w, height: h, rotation: newBox.rotation };
                }}
            />
        </Group>
    );
});


