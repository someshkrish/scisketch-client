import React, { useState, useEffect } from "react";
import { Stage, Layer, Rect, Circle, Text } from "react-konva";
import initialShapes from "./shapes.json";

const CanvasArea = ({ zoom }) => {
    // Load from localStorage if available, otherwise use file
    const [shapes, setShapes] = useState(() => {
        const saved = localStorage.getItem("canvasShapes");
        return saved ? JSON.parse(saved) : initialShapes.shapes;
    });

    // Auto-save to localStorage whenever shapes change
    useEffect(() => {
        localStorage.setItem("canvasShapes", JSON.stringify(shapes));
    }, [shapes]);

    // Handle dragging
    const handleDragEnd = (e, id) => {
        const { x, y } = e.target.position();
        setShapes((prev) =>
            prev.map((shape) => (shape.id === id ? { ...shape, x, y } : shape))
        );
    };

    // Handle transform updates (scale, rotation, etc.)
    const handleTransform = (e, id) => {
        const node = e.target;
        setShapes((prev) =>
            prev.map((shape) =>
                shape.id === id
                    ? {
                        ...shape,
                        x: node.x(),
                        y: node.y(),
                        rotation: node.rotation(),
                        scaleX: node.scaleX(),
                        scaleY: node.scaleY(),
                    }
                    : shape
            )
        );
    };

    // Render shapes
    const renderShape = (shape) => {
        const commonProps = {
            key: shape.id,
            ...shape,
            onDragEnd: (e) => handleDragEnd(e, shape.id),
            onTransformEnd: (e) => handleTransform(e, shape.id),
        };

        switch (shape.type) {
            case "rect":
                return <Rect {...commonProps} />;
            case "circle":
                return <Circle {...commonProps} />;
            case "text":
                return <Text {...commonProps} />;
            default:
                return null;
        }
    };


    const scale = zoom / 100;
    const baseWidth = 900;
    const baseHeight = 550;

    const width = baseWidth * scale;
    const height = baseHeight * scale;
    return (
        <div className="flex-1 flex items-center justify-center">
            <div
                className="bg-white border border-gray-300 shadow-md rounded-lg mt-24"
                style={{
                    width: `${width}px`,
                    height: `${height}px`,
                    overflow: "hidden",
                    transition: "width 0.2s, height 0.2s", // smooth zoom
                }}
            >
                <Stage
                    width={baseWidth}
                    height={baseHeight}
                    scaleX={scale}
                    scaleY={scale}
                    x={(baseWidth - baseWidth * scale) / 2}
                    y={(baseHeight - baseHeight * scale) / 2}
                >
                    <Layer>{shapes.map((shape) => renderShape(shape))}</Layer>
                </Stage>
            </div>
        </div>
    );
};

export default CanvasArea;
