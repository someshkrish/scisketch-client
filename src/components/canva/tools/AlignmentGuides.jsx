import { useState, useEffect } from 'react';
import { Layer, Line, Circle, Group, Rect } from 'react-konva';

const AlignmentGuides = ({ 
  stageRef, 
  selectedIds,
  allShapes, 
  canvasWidth, 
  canvasHeight,
  canvasOffsetX = 0,
  canvasOffsetY = 0,
  snapThreshold = 8,
  enabled = true
}) => {
  const [guides, setGuides] = useState([]);
  const [highlightedObjects, setHighlightedObjects] = useState([]);
  const [updateTrigger, setUpdateTrigger] = useState(0);

  // Force update on every animation frame while dragging
  useEffect(() => {
    if (!enabled || selectedIds.length === 0) {
      setGuides([]);
      setHighlightedObjects([]);
      return;
    }

    let animationFrameId;
    const updateGuides = () => {
      setUpdateTrigger(prev => prev + 1);
      animationFrameId = requestAnimationFrame(updateGuides);
    };

    animationFrameId = requestAnimationFrame(updateGuides);
    console.log("ani", animationFrameId);
    return () => {
      if (animationFrameId) {
        console.log("cancelling");
        cancelAnimationFrame(animationFrameId);
      }
    };
  }, [selectedIds, enabled]);

  // Calculate guides
  useEffect(() => {
    if (!enabled || !stageRef.current || selectedIds.length === 0) {
      setGuides([]);
      setHighlightedObjects([]);
      return;
    }

    const stage = stageRef.current;
    const scale = stage.scaleX();
    
    // Get all selected nodes
    const selectedNodes = selectedIds
      .map(id => stage.findOne(`#${id}`))
      .filter(node => node && node.isDragging && node.isDragging());

    console.log("isDragging: ", selectedNodes);

    if (selectedNodes.length === 0) {
      setGuides([]);
      setHighlightedObjects([]);
      return;
    }

    // Get bounding box of all selected nodes
    let minX = Infinity, minY = Infinity;
    let maxX = -Infinity, maxY = -Infinity;
    
    selectedNodes.forEach(node => {
      const box = node.getClientRect();
      const worldX1 = (box.x - stage.x()) / scale;
      const worldY1 = (box.y - stage.y()) / scale;
      const worldX2 = worldX1 + box.width / scale;
      const worldY2 = worldY1 + box.height / scale;
      
      minX = Math.min(minX, worldX1);
      minY = Math.min(minY, worldY1);
      maxX = Math.max(maxX, worldX2);
      maxY = Math.max(maxY, worldY2);
    });
    
    const selectionBounds = {
      left: minX,
      top: minY,
      right: maxX,
      bottom: maxY,
      centerX: (minX + maxX) / 2,
      centerY: (minY + maxY) / 2,
      width: maxX - minX,
      height: maxY - minY
    };

    console.log(stage.x())
    console.log(selectionBounds)

    const newGuides = [];
    const newHighlightedObjects = [];
    const threshold = snapThreshold / scale;

    console.log(canvasOffsetX, canvasOffsetY)
    // Canvas bounds
    const canvasCenterX = canvasOffsetX + canvasWidth / 2;
    const canvasCenterY = canvasOffsetY + canvasHeight / 2;
    const canvasLeft = canvasOffsetX;
    const canvasRight = canvasOffsetX + canvasWidth;
    const canvasTop = canvasOffsetY;
    const canvasBottom = canvasOffsetY + canvasHeight;

    let canvasAligned = false;

    // Check canvas center alignment (horizontal)
    if (Math.abs(selectionBounds.centerX - canvasCenterX) < threshold || Math.abs(selectionBounds.right - canvasCenterX) < threshold || Math.abs(selectionBounds.left - canvasCenterX) < threshold) {
      newGuides.push({
        type: 'vertical-solid',
        position: canvasCenterX,
        color: '#FF00FF'
      });
      canvasAligned = true;
    }

    // Check canvas center alignment (vertical)
    if (Math.abs(selectionBounds.centerY - canvasCenterY) < threshold || Math.abs(selectionBounds.top - canvasCenterY) < threshold || Math.abs(selectionBounds.bottom - canvasCenterY) < threshold) {
      newGuides.push({
        type: 'horizontal-solid',
        position: canvasCenterY,
        color: '#FF00FF'
      });
      canvasAligned = true;
    }

    // Add canvas bounding box if aligned
    if (canvasAligned) {
      newHighlightedObjects.push({
        id: 'canvas',
        x: canvasLeft,
        y: canvasTop,
        width: canvasWidth,
        height: canvasHeight,
        color: '#FF0000'
      });
    }

    // Canvas edge guides
    if (Math.abs(selectionBounds.left - canvasLeft) < threshold) {
      newGuides.push({
        type: 'vertical-solid',
        position: canvasLeft,
        color: '#FF00FF'
      });
    }

    if (Math.abs(selectionBounds.right - canvasRight) < threshold) {
      newGuides.push({
        type: 'vertical-solid',
        position: canvasRight,
        color: '#FF00FF'
      });
    }

    if (Math.abs(selectionBounds.top - canvasTop) < threshold) {
      newGuides.push({
        type: 'horizontal-solid',
        position: canvasTop,
        color: '#FF00FF'
      });
    }

    if (Math.abs(selectionBounds.bottom - canvasBottom) < threshold) {
      newGuides.push({
        type: 'horizontal-solid',
        position: canvasBottom,
        color: '#FF00FF'
      });
    }

    // Equal spacing indicators - Build distance map
    const spacingMap = {
      horizontal: new Map(), // Map<distance, Array<{shape, gap, ...}>>
      vertical: new Map()
    };

    // Object-to-object alignment
    const otherShapes = allShapes.filter(s => !selectedIds.includes(s.id));

    otherShapes.forEach(shape => {
      const shapeNode = stage.findOne(`#${shape.id}`);
      if (!shapeNode) return;

      const box = shapeNode.getClientRect();
      const worldX1 = (box.x - stage.x()) / scale;
      const worldY1 = (box.y - stage.y()) / scale;
      const worldX2 = worldX1 + box.width / scale;
      const worldY2 = worldY1 + box.height / scale;
      const shapeCenterX = (worldX1 + worldX2) / 2;
      const shapeCenterY = (worldY1 + worldY2) / 2;
      const shapeWidth = worldX2 - worldX1;
      const shapeHeight = worldY2 - worldY1;

      let alignmentType = null;
      const alignments = {
        vertical: [],
        horizontal: []
      };

      // Check all vertical alignments
      if (Math.abs(selectionBounds.left - worldX1) < threshold) {
        alignments.vertical.push('left');
      }
      if (Math.abs(selectionBounds.right - worldX2) < threshold) {
        alignments.vertical.push('right');
      }
      if (Math.abs(selectionBounds.centerX - shapeCenterX) < threshold) {
        alignments.vertical.push('center');
      }

      // Check all horizontal alignments
      if (Math.abs(selectionBounds.top - worldY1) < threshold) {
        alignments.horizontal.push('top');
      }
      if (Math.abs(selectionBounds.bottom - worldY2) < threshold) {
        alignments.horizontal.push('bottom');
      }
      if (Math.abs(selectionBounds.centerY - shapeCenterY) < threshold) {
        alignments.horizontal.push('center');
      }

      const isVerticallyAligned = alignments.vertical.length > 0;
      const isHorizontallyAligned = alignments.horizontal.length > 0;

      // Add highlight box if aligned
      if (isVerticallyAligned || isHorizontallyAligned) {
        newHighlightedObjects.push({
          id: shape.id,
          x: worldX1,
          y: worldY1,
          width: shapeWidth,
          height: shapeHeight,
          color: '#FF0000'
        });
      }

      // Draw single vertical alignment line
      if (isVerticallyAligned) {
        let minY = Math.min(selectionBounds.top, worldY1);
        let maxY = Math.max(selectionBounds.bottom, worldY2);
        let centreAlign = false;
        
        let position;
        if (alignments.vertical.includes('left')) {
          position = worldX1;
        } else if (alignments.vertical.includes('right')) {
          position = worldX2;
        } else if (alignments.vertical.includes('center')) {
          position = shapeCenterX;
          minY = Math.min(selectionBounds.centerY, shapeCenterY);
          maxY = Math.max(selectionBounds.centerY, shapeCenterY);
          centreAlign = true;
        }
        
        if (position !== undefined) {
          newGuides.push({
            type: centreAlign ? 'vertical-line-centre' : 'vertical-line',
            position: position,
            y1: minY,
            y2: maxY,
            color: '#FF00FF'
          });
        }
      }

      // Draw single horizontal alignment line
      if (isHorizontallyAligned) {
        let minX = Math.min(selectionBounds.left, worldX1);
        let maxX = Math.max(selectionBounds.right, worldX2);
        let centreAlign = false;
        
        let position;
        if (alignments.horizontal.includes('top')) {
          position = worldY1;
        } else if (alignments.horizontal.includes('bottom')) {
          position = worldY2;
        } else if (alignments.horizontal.includes('center')) {
          position = shapeCenterY;
          minX = Math.min(selectionBounds.centerX, shapeCenterX);
          maxX = Math.max(selectionBounds.centerX, shapeCenterX);
          centreAlign = true;
        }
        
        if (position !== undefined) {
          newGuides.push({
            type: centreAlign ? 'horizontal-line-centre' : 'horizontal-line',
            position: position,
            x1: minX,
            x2: maxX,
            color: '#FF00FF'
          });
        }
      }

      // Horizontal spacing (object to the right of selection)
      const horizontalGap = worldX1 - selectionBounds.right;
      if (horizontalGap > 5 / scale && horizontalGap < 150 / scale) {
        // Check if vertical bounds have any overlap
        const selectionTop = selectionBounds.top;
        const selectionBottom = selectionBounds.bottom;
        const shapeTop = worldY1;
        const shapeBottom = worldY2;

        // Check if there's any overlap in vertical direction
        const hasOverlap = !(selectionBottom < shapeTop || selectionTop > shapeBottom);

        if (hasOverlap) {
          // Calculate overlapping Y range
          const overlapTop = Math.max(selectionTop, shapeTop);
          const overlapBottom = Math.min(selectionBottom, shapeBottom);
          const overlapY = (overlapTop + overlapBottom) / 2;

          const roundedGap = Math.round(horizontalGap);
          if (!spacingMap.horizontal.has(roundedGap)) {
            spacingMap.horizontal.set(roundedGap, []);
          }
          spacingMap.horizontal.get(roundedGap).push({
            shape,
            x1: selectionBounds.right,
            x2: worldX1,
            y: overlapY,
            distance: roundedGap
          });
        }
      }

      // Vertical spacing (object below selection)
      const verticalGap = worldY1 - selectionBounds.bottom;
      if (verticalGap > 5 / scale && verticalGap < 150 / scale) {
        // Check if horizontal bounds have any overlap
        const selectionLeft = selectionBounds.left;
        const selectionRight = selectionBounds.right;
        const shapeLeft = worldX1;
        const shapeRight = worldX2;

        // Check if there's any overlap in horizontal direction
        const hasOverlap = !(selectionRight < shapeLeft || selectionLeft > shapeRight);

        if (hasOverlap) {
          // Calculate overlapping X range
          const overlapLeft = Math.max(selectionLeft, shapeLeft);
          const overlapRight = Math.min(selectionRight, shapeRight);
          const overlapX = (overlapLeft + overlapRight) / 2;

          const roundedGap = Math.round(verticalGap);
          if (!spacingMap.vertical.has(roundedGap)) {
            spacingMap.vertical.set(roundedGap, []);
          }
          spacingMap.vertical.get(roundedGap).push({
            shape,
            y1: selectionBounds.bottom,
            y2: worldY1,
            x: overlapX,
            distance: roundedGap
          });
        }
      }
    });

    // Add spacing guides from the map
    spacingMap.horizontal.forEach((spacings, distance) => {
      spacings.forEach(spacing => {
        newGuides.push({
          type: 'spacing',
          orientation: 'horizontal',
          x1: spacing.x1,
          x2: spacing.x2,
          y: spacing.y,
          color: '#FF00FF',
          distance: spacing.distance
        });
      });
    });

    spacingMap.vertical.forEach((spacings, distance) => {
      spacings.forEach(spacing => {
        newGuides.push({
          type: 'spacing',
          orientation: 'vertical',
          y1: spacing.y1,
          y2: spacing.y2,
          x: spacing.x,
          color: '#FF00FF',
          distance: spacing.distance
        });
      });
    });

    setGuides(newGuides);
    setHighlightedObjects(newHighlightedObjects);
  }, [updateTrigger, selectedIds, allShapes, enabled, stageRef, canvasWidth, canvasHeight, canvasOffsetX, canvasOffsetY, snapThreshold]);

  if (!enabled || !stageRef.current) {
    return null;
  }

  const stage = stageRef.current;
  const scale = stage.scaleX();
  const stageWidth = stage.width() / scale;
  const stageHeight = stage.height() / scale;

  return (
    <Layer listening={false}>
      <Group>
        {/* Highlight boxes for aligned objects - RED BORDERS */}
        {highlightedObjects.map((obj, idx) => (
          <Rect
            key={`highlight-${obj.id || idx}`}
            x={obj.x}
            y={obj.y}
            width={obj.width}
            height={obj.height}
            stroke={obj.color}
            strokeWidth={2 / scale}
            fill="transparent"
            opacity={0.8}
          />
        ))}

        {/* Alignment guide lines */}
        {guides.map((guide, idx) => {
          if (guide.type === 'vertical-solid') {
            return (
              <Line
                key={`guide-v-${idx}-${guide.position}`}
                points={[guide.position, -stageHeight * 2, guide.position, stageHeight * 3]}
                stroke={guide.color}
                strokeWidth={1.5 / scale}
                opacity={0.85}
              />
            );
          } else if (guide.type === 'horizontal-solid') {
            return (
              <Line
                key={`guide-h-${idx}-${guide.position}`}
                points={[-stageWidth * 2, guide.position, stageWidth * 3, guide.position]}
                stroke={guide.color}
                strokeWidth={1.5 / scale}
                opacity={0.85}
              />
            );
          } else if (guide.type === 'vertical-line' || guide.type === 'vertical-line-centre') {
            // Single vertical line between aligned objects
            if(guide.type === 'vertical-line') {
              return (
                <Line
                  key={`vline-${idx}`}
                  points={[guide.position, guide.y1, guide.position, guide.y2]}
                  stroke={guide.color}
                  strokeWidth={1.5 / scale}
                  opacity={0.85}
                />
              );
            } else if(guide.type === 'vertical-line-centre') {
              return (
                <Group key={`vline-centre-${idx}`}>
                  {/* Vertical line */}
                  <Line
                    points={[guide.position, guide.y1, guide.position, guide.y2]}
                    stroke={guide.color}
                    strokeWidth={1.5 / scale}
                    opacity={0.85}
                  />
                  {/* Dot at start position */}
                  <Circle
                    x={guide.position}
                    y={guide.y1}
                    radius={2}
                    fill={guide.color}
                    opacity={0.85}
                  />
                  {/* Dot at end position */}
                  <Circle
                    x={guide.position}
                    y={guide.y2}
                    radius={2}
                    fill={guide.color}
                    opacity={0.85}
                  />
                </Group>
              ); 
            }
          } else if (guide.type === 'horizontal-line' || guide.type === 'horizontal-line-centre') {
            // Single horizontal line between aligned objects
            if(guide.type === 'horizontal-line') {
              return (
                <Line
                  key={`hline-${idx}`}
                  points={[guide.x1, guide.position, guide.x2, guide.position]}
                  stroke={guide.color}
                  strokeWidth={1.5 / scale}
                  opacity={0.85}
                />
              );
            } else if(guide.type === 'horizontal-line-centre') {
              return (
                <Group key={`hline-centre-${idx}`}>
                  {/* horizontal line */}
                  <Line
                    points={[guide.x1, guide.position, guide.x2, guide.position]}
                    stroke={guide.color}
                    strokeWidth={1.5 / scale}
                    opacity={0.85}
                  />
                  {/* Dot at start position */}
                  <Circle
                    x={guide.x1}
                    y={guide.position}
                    radius={2}
                    fill={guide.color}
                    opacity={0.85}
                  />
                  {/* Dot at end position */}
                  <Circle
                    x={guide.x2}
                    y={guide.position}
                    radius={2}
                    fill={guide.color}
                    opacity={0.85}
                  />
                </Group>
              ); 
            }
          } else if (guide.type === 'spacing') {
            if (guide.orientation === 'horizontal') {
              const midY = guide.y;
              const arrowSize = 5 / scale;
              return (
                <Group key={`spacing-h-${idx}`}>
                  <Line
                    points={[guide.x1, midY, guide.x2, midY]}
                    stroke={guide.color}
                    strokeWidth={1.2 / scale}
                    opacity={0.7}
                  />
                  <Line
                    points={[guide.x1, midY - arrowSize, guide.x1, midY + arrowSize]}
                    stroke={guide.color}
                    strokeWidth={1.2 / scale}
                    opacity={0.7}
                  />
                  <Line
                    points={[guide.x2, midY - arrowSize, guide.x2, midY + arrowSize]}
                    stroke={guide.color}
                    strokeWidth={1.2 / scale}
                    opacity={0.7}
                  />
                </Group>
              );
            } else {
              const midX = guide.x;
              const arrowSize = 5 / scale;
              return (
                <Group key={`spacing-v-${idx}`}>
                  <Line
                    points={[midX, guide.y1, midX, guide.y2]}
                    stroke={guide.color}
                    strokeWidth={1.2 / scale}
                    opacity={0.7}
                  />
                  <Line
                    points={[midX - arrowSize, guide.y1, midX + arrowSize, guide.y1]}
                    stroke={guide.color}
                    strokeWidth={1.2 / scale}
                    opacity={0.7}
                  />
                  <Line
                    points={[midX - arrowSize, guide.y2, midX + arrowSize, guide.y2]}
                    stroke={guide.color}
                    strokeWidth={1.2 / scale}
                    opacity={0.7}
                  />
                </Group>
              );
            }
          }
          return null;
        })}
      </Group>
    </Layer>
  );
};

export default AlignmentGuides;