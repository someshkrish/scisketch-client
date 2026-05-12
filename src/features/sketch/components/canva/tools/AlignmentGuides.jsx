import { useState, useEffect } from 'react';
import { Layer, Line, Circle, Group, Rect } from 'react-konva';
import { canvas as C } from '@/theme/colors';
import {
  getShapeWorldBounds,
  collectAlignmentPositions,
} from './AlignmentUtils';

/* ======================================================
   THEME COLORS (sourced from centralized theme)
   ====================================================== */

const CANVAS_GUIDE_COLOR = C.canvasGuide;
const OBJECT_ALIGN_COLOR = C.objectAlign;
const SPACING_GUIDE_COLOR = C.spacingGuide;
const HIGHLIGHT_BOX_COLOR = C.highlightBox;
const ROTATION_BOUND_COLOR = C.rotationBound;
const GUIDE_ALIGNMENT_THRESHOLD = 0.1;

const isWithinGuideThreshold = (difference) => (
  difference >= 0 && difference < GUIDE_ALIGNMENT_THRESHOLD
);

const getHorizontalGuideSpan = (selectionBounds, targetBounds) => {
  const overlapStart = Math.max(selectionBounds.left, targetBounds.left);
  const overlapEnd = Math.min(selectionBounds.right, targetBounds.right);

  if (overlapEnd >= overlapStart) {
    return { x1: overlapStart, x2: overlapEnd };
  }

  if (selectionBounds.right < targetBounds.left) {
    return { x1: selectionBounds.right, x2: targetBounds.left };
  }

  return { x1: targetBounds.right, x2: selectionBounds.left };
};

const getVerticalGuideSpan = (selectionBounds, targetBounds) => {
  const overlapStart = Math.max(selectionBounds.top, targetBounds.top);
  const overlapEnd = Math.min(selectionBounds.bottom, targetBounds.bottom);

  if (overlapEnd >= overlapStart) {
    return { y1: overlapStart, y2: overlapEnd };
  }

  if (selectionBounds.bottom < targetBounds.top) {
    return { y1: selectionBounds.bottom, y2: targetBounds.top };
  }

  return { y1: targetBounds.bottom, y2: selectionBounds.top };
};

const AlignmentGuides = ({ 
  stageRef, 
  selectedIds,
  allShapes, 
  canvasWidth, 
  canvasHeight,
  canvasOffsetX = 0,
  canvasOffsetY = 0,
  enabled = true
}) => {
  const [guides, setGuides] = useState([]);
  const [highlightedObjects, setHighlightedObjects] = useState([]);
  const [updateTrigger, setUpdateTrigger] = useState(0);
  const [selectedNodesBounds, setSelectedNodesBounds] = useState([]);

  // Force update on every animation frame while dragging
  useEffect(() => {
    if (!enabled || selectedIds.length === 0) {
      setGuides([]);
      setHighlightedObjects([]);
      setSelectedNodesBounds([]);
      return;
    }

    let animationFrameId;
    const updateGuides = () => {
      setUpdateTrigger(prev => prev + 1);
      animationFrameId = requestAnimationFrame(updateGuides);
    };

    animationFrameId = requestAnimationFrame(updateGuides);
    return () => {
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
      }
    };
  }, [selectedIds, enabled]);

  // Calculate guides
  useEffect(() => {
    if (!enabled || !stageRef.current || selectedIds.length === 0) {
      setGuides([]);
      setHighlightedObjects([]);
      setSelectedNodesBounds([]);
      return;
    }

    const stage = stageRef.current;
    
    // Get all selected nodes
    const selectedNodes = selectedIds
      .map(id => stage.findOne(`#${id}`))
      .filter(node => node && node.isDragging && node.isDragging());

    if (selectedNodes.length === 0) {
      setGuides([]);
      setHighlightedObjects([]);
      setSelectedNodesBounds([]);
      return;
    }

    // Get bounding box of all selected nodes using shared utility
    const selectedNodesBounds = selectedNodes.map(node => {
      const b = getShapeWorldBounds(node, stage);
      return { x: b.left, y: b.top, width: b.width, height: b.height, isRotated: b.isRotated };
    });

    let minX = Infinity, minY = Infinity;
    let maxX = -Infinity, maxY = -Infinity;
    selectedNodesBounds.forEach(b => {
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.width);
      maxY = Math.max(maxY, b.y + b.height);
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

    const newGuides = [];
    const newHighlightedObjects = [];
    // Canvas bounds
    const canvasCenterX = canvasOffsetX + canvasWidth / 2;
    const canvasCenterY = canvasOffsetY + canvasHeight / 2;
    const canvasLeft = canvasOffsetX;
    const canvasRight = canvasOffsetX + canvasWidth;
    const canvasTop = canvasOffsetY;
    const canvasBottom = canvasOffsetY + canvasHeight;

    let canvasAligned = false;

    // Check canvas center alignment (horizontal)
    if (isWithinGuideThreshold(Math.abs(selectionBounds.centerX - canvasCenterX)) || isWithinGuideThreshold(Math.abs(selectionBounds.right - canvasCenterX)) || isWithinGuideThreshold(Math.abs(selectionBounds.left - canvasCenterX))) {
      newGuides.push({
        type: 'vertical-solid',
        position: canvasCenterX,
        color: CANVAS_GUIDE_COLOR
      });
      canvasAligned = true;
    }

    // Check canvas center alignment (vertical)
    if (isWithinGuideThreshold(Math.abs(selectionBounds.centerY - canvasCenterY)) || isWithinGuideThreshold(Math.abs(selectionBounds.top - canvasCenterY)) || isWithinGuideThreshold(Math.abs(selectionBounds.bottom - canvasCenterY))) {
      newGuides.push({
        type: 'horizontal-solid',
        position: canvasCenterY,
        color: CANVAS_GUIDE_COLOR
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
        color: CANVAS_GUIDE_COLOR
      });
    }

    // Canvas edge guides (same-edge + cross-edge)
    // Vertical edges: check both selection left AND right against each canvas edge
    if (isWithinGuideThreshold(Math.abs(selectionBounds.left - canvasLeft)) || isWithinGuideThreshold(Math.abs(selectionBounds.right - canvasLeft))) {
      newGuides.push({
        type: 'vertical-solid',
        position: canvasLeft,
        color: CANVAS_GUIDE_COLOR
      });
    }

    if (isWithinGuideThreshold(Math.abs(selectionBounds.right - canvasRight)) || isWithinGuideThreshold(Math.abs(selectionBounds.left - canvasRight))) {
      newGuides.push({
        type: 'vertical-solid',
        position: canvasRight,
        color: CANVAS_GUIDE_COLOR
      });
    }

    // Horizontal edges: check both selection top AND bottom against each canvas edge
    if (isWithinGuideThreshold(Math.abs(selectionBounds.top - canvasTop)) || isWithinGuideThreshold(Math.abs(selectionBounds.bottom - canvasTop))) {
      newGuides.push({
        type: 'horizontal-solid',
        position: canvasTop,
        color: CANVAS_GUIDE_COLOR
      });
    }

    if (isWithinGuideThreshold(Math.abs(selectionBounds.bottom - canvasBottom)) || isWithinGuideThreshold(Math.abs(selectionBounds.top - canvasBottom))) {
      newGuides.push({
        type: 'horizontal-solid',
        position: canvasBottom,
        color: CANVAS_GUIDE_COLOR
      });
    }

    // Equal spacing indicators - Build distance map
    const spacingCandidates = {
      horizontal: [],
      vertical: []
    };

    // Object-to-object alignment — use shared utility for bounds
    const { otherShapeBounds } = collectAlignmentPositions(
      stage, selectedIds, allShapes, canvasWidth, canvasHeight, canvasOffsetX, canvasOffsetY
    );

    const otherShapes = allShapes.filter(s => !selectedIds.includes(s.id));

    otherShapes.forEach(shape => {
      const bounds = otherShapeBounds.get(shape.id);
      if (!bounds) return;

      const worldX1 = bounds.left;
      const worldY1 = bounds.top;
      const worldX2 = bounds.right;
      const worldY2 = bounds.bottom;
      const shapeCenterX = bounds.centerX;
      const shapeCenterY = bounds.centerY;
      const shapeWidth = bounds.width;
      const shapeHeight = bounds.height;

      let alignmentType = null;
      const alignments = {
        vertical: [],
        horizontal: []
      };

      // Check all vertical alignments
      if (isWithinGuideThreshold(Math.abs(selectionBounds.left - worldX1)) || isWithinGuideThreshold(Math.abs(selectionBounds.right - worldX1))) {
        alignments.vertical.push('left');
      }
      if (isWithinGuideThreshold(Math.abs(selectionBounds.right - worldX2)) || isWithinGuideThreshold(Math.abs(selectionBounds.left - worldX2))) {
        alignments.vertical.push('right');
      }
      if (isWithinGuideThreshold(Math.abs(selectionBounds.centerX - shapeCenterX))) {
        alignments.vertical.push('center');
      }

      // Check all horizontal alignments
      if (isWithinGuideThreshold(Math.abs(selectionBounds.top - worldY1)) || isWithinGuideThreshold(Math.abs(selectionBounds.bottom - worldY1))) {
        alignments.horizontal.push('top');
      }
      if (isWithinGuideThreshold(Math.abs(selectionBounds.bottom - worldY2)) || isWithinGuideThreshold(Math.abs(selectionBounds.top - worldY2))) {
        alignments.horizontal.push('bottom');
      }
      if (isWithinGuideThreshold(Math.abs(selectionBounds.centerY - shapeCenterY))) {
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
          color: HIGHLIGHT_BOX_COLOR
        });
      }

      // Draw single vertical alignment line
      if (isVerticallyAligned) {
        const span = getVerticalGuideSpan(selectionBounds, bounds);
        let minY = span.y1;
        let maxY = span.y2;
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
            color: OBJECT_ALIGN_COLOR
          });
        }
      }

      // Draw single horizontal alignment line
      if (isHorizontallyAligned) {
        const span = getHorizontalGuideSpan(selectionBounds, bounds);
        let minX = span.x1;
        let maxX = span.x2;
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
            color: OBJECT_ALIGN_COLOR
          });
        }
      }

      // Horizontal spacing candidates (objects to the right)
      const horizontalGapRight = worldX1 - selectionBounds.right;
      if (horizontalGapRight > 0) {
        const hasOverlap = !(selectionBounds.bottom < worldY1 || selectionBounds.top > worldY2);
        if (hasOverlap) {
          const overlapTop = Math.max(selectionBounds.top, worldY1);
          const overlapBottom = Math.min(selectionBounds.bottom, worldY2);
          const overlapY = (overlapTop + overlapBottom) / 2;

          spacingCandidates.horizontal.push({
            shape,
            side: 'right',
            gap: horizontalGapRight,
            x1: selectionBounds.right,
            x2: worldX1,
            y: overlapY,
            shapeX: worldX1,
            shapeY: worldY1,
            shapeWidth: worldX2 - worldX1,
            shapeHeight: worldY2 - worldY1,
            shapeRight: worldX2
          });
        }
      }

      // Objects to the left
      const horizontalGapLeft = selectionBounds.left - worldX2;
      if (horizontalGapLeft > 0) {
        const hasOverlap = !(selectionBounds.bottom < worldY1 || selectionBounds.top > worldY2);
        if (hasOverlap) {
          const overlapTop = Math.max(selectionBounds.top, worldY1);
          const overlapBottom = Math.min(selectionBounds.bottom, worldY2);
          const overlapY = (overlapTop + overlapBottom) / 2;

          spacingCandidates.horizontal.push({
            shape,
            side: 'left',
            gap: horizontalGapLeft,
            x1: worldX2,
            x2: selectionBounds.left,
            y: overlapY,
            shapeX: worldX1,
            shapeY: worldY1,
            shapeWidth: worldX2 - worldX1,
            shapeHeight: worldY2 - worldY1,
            shapeRight: worldX2
          });
        }
      }

      // Vertical spacing candidates (objects below)
      const verticalGapBelow = worldY1 - selectionBounds.bottom;
      if (verticalGapBelow > 0) {
        const hasOverlap = !(selectionBounds.right < worldX1 || selectionBounds.left > worldX2);
        if (hasOverlap) {
          const overlapLeft = Math.max(selectionBounds.left, worldX1);
          const overlapRight = Math.min(selectionBounds.right, worldX2);
          const overlapX = (overlapLeft + overlapRight) / 2;

          spacingCandidates.vertical.push({
            shape,
            side: 'below',
            gap: verticalGapBelow,
            y1: selectionBounds.bottom,
            y2: worldY1,
            x: overlapX,
            shapeX: worldX1,
            shapeY: worldY1,
            shapeWidth: worldX2 - worldX1,
            shapeHeight: worldY2 - worldY1,
            shapeBottom: worldY2
          });
        }
      }

      // Objects above
      const verticalGapAbove = selectionBounds.top - worldY2;
      if (verticalGapAbove > 0) {
        const hasOverlap = !(selectionBounds.right < worldX1 || selectionBounds.left > worldX2);
        if (hasOverlap) {
          const overlapLeft = Math.max(selectionBounds.left, worldX1);
          const overlapRight = Math.min(selectionBounds.right, worldX2);
          const overlapX = (overlapLeft + overlapRight) / 2;

          spacingCandidates.vertical.push({
            shape,
            side: 'above',
            gap: verticalGapAbove,
            y1: worldY2,
            y2: selectionBounds.top,
            x: overlapX,
            shapeX: worldX1,
            shapeY: worldY1,
            shapeWidth: worldX2 - worldX1,
            shapeHeight: worldY2 - worldY1,
            shapeBottom: worldY2
          });
        }
      }
    });

    // Find equal spacing groups (horizontal)
    const horizontalSpacingGroups = new Map();
    spacingCandidates.horizontal.forEach(candidate => {
      const roundedGap = Math.round(candidate.gap);
      if (!horizontalSpacingGroups.has(roundedGap)) {
        horizontalSpacingGroups.set(roundedGap, []);
      }
      horizontalSpacingGroups.get(roundedGap).push(candidate);
    });

    // Add horizontal spacing guides only for equal spacing (2+ objects at same distance)
    horizontalSpacingGroups.forEach((group, distance) => {
      let spacingFound = false;
      let leftNode = null;
      let rightNode = null;

      if (group.length >= 2) {
        leftNode = group.filter(node => node.side === 'left')[0];
        rightNode = group.filter(node => node.side === 'right')[0];

        if(leftNode != undefined && rightNode != undefined) {
          spacingFound = true;
          [leftNode, rightNode].forEach(spacing => {
            newGuides.push({
              type: 'spacing',
              orientation: 'horizontal',
              x1: spacing.x1,
              x2: spacing.x2,
              y: spacing.y,
              color: SPACING_GUIDE_COLOR,
              distance: Math.round(spacing.gap)
            });
            
            newHighlightedObjects.push({
              id: `spacing-${spacing.shape.id}`,
              x: spacing.shapeX,
              y: spacing.shapeY,
              width: spacing.shapeWidth,
              height: spacing.shapeHeight,
              color: SPACING_GUIDE_COLOR
            });
          });
        } 
      } else if (group.length === 1) {
        // Single object - check if selection is between two objects with equal spacing
        const candidate = group[0];
        
        // Find if there's another object on the opposite side with same distance
        const oppositeSide = candidate.side === 'right' ? 'left' : 'right';
        const hasEqualOpposite = spacingCandidates.horizontal.some(other => 
          other.side === oppositeSide && Math.abs(other.gap - candidate.gap) < 2 // There might be offset of 1px in distance
        );
        if (hasEqualOpposite) {
          spacingFound = true;
          newGuides.push({
            type: 'spacing',
            orientation: 'horizontal',
            x1: candidate.x1,
            x2: candidate.x2,
            y: candidate.y,
            color: SPACING_GUIDE_COLOR,
            distance: Math.round(candidate.gap)
          });
          
          newHighlightedObjects.push({
            id: `spacing-${candidate.shape.id}`,
            x: candidate.shapeX,
            y: candidate.shapeY,
            width: candidate.shapeWidth,
            height: candidate.shapeHeight,
            color: SPACING_GUIDE_COLOR
          });
        } else {
          if(candidate.side === 'right') {
            rightNode = candidate;
          } else {
            leftNode = candidate;
          }
        }
      }
        
      if(!spacingFound && group.length >= 1) {
        if(leftNode == undefined && rightNode != undefined) {
          // Only right node exists - check if there's another object further right with same spacing pattern
          // Pattern: (Selection) --gap--> [rightNode] --gap--> [nextRightNode?]
          const rightNodeWidth = rightNode.shapeWidth;
          const expectedNextGap = Math.round(rightNode.gap + rightNodeWidth + rightNode.gap);
          
          // Look for objects at the expected distance
          if(horizontalSpacingGroups.has(expectedNextGap)) {
            const nextRightCandidates = horizontalSpacingGroups.get(expectedNextGap);
            const nextRightNode = nextRightCandidates.find(node => (node.side === 'right' && node.y >= rightNode.shapeY && node.y <= (rightNode.shapeY + rightNode.shapeHeight)));
            
            if(nextRightNode != undefined) {
              // Found matching pattern - show spacing for both right nodes
              newGuides.push({
                type: 'spacing',
                orientation: 'horizontal',
                x1: rightNode.x1,
                x2: rightNode.x2,
                y: rightNode.y,
                color: SPACING_GUIDE_COLOR,
                distance: Math.round(rightNode.gap)
              });

              newGuides.push({
                type: 'spacing',
                orientation: 'horizontal',
                x1: rightNode.x2 + rightNodeWidth,
                x2: nextRightNode.x2,
                y: nextRightNode.y,
                color: SPACING_GUIDE_COLOR,
                distance: Math.round(nextRightNode.gap)
              });

              [rightNode, nextRightNode].forEach(spacing => {
                newHighlightedObjects.push({
                  id: `spacing-${spacing.shape.id}`,
                  x: spacing.shapeX,
                  y: spacing.shapeY,
                  width: spacing.shapeWidth,
                  height: spacing.shapeHeight,
                  color: SPACING_GUIDE_COLOR
                });
              });
            }
          }
        } else if(rightNode == undefined && leftNode != undefined) {
          // Only left node exists - check if there's another object further left with same spacing pattern
          // Pattern: [nextLeftNode?] --gap--> [leftNode] --gap--> (Selection)
          const leftNodeWidth = leftNode.shapeWidth;
          const expectedNextGap = Math.round(leftNode.gap + leftNodeWidth + leftNode.gap);
          
          // Look for objects at the expected distance
          if(horizontalSpacingGroups.has(expectedNextGap)) {
            const nextLeftCandidates = horizontalSpacingGroups.get(expectedNextGap);
            const nextLeftNode = nextLeftCandidates.find(node => (node.side === 'left' && node.y >= leftNode.shapeY && node.y <= (leftNode.shapeY + leftNode.shapeHeight)));
            
            if(nextLeftNode != undefined) {
              // Found matching pattern - show spacing for both left nodes
              newGuides.push({
                type: 'spacing',
                orientation: 'horizontal',
                x1: leftNode.x1,
                x2: leftNode.x2,
                y: leftNode.y,
                color: SPACING_GUIDE_COLOR,
                distance: Math.round(leftNode.gap)
              });
              newGuides.push({
                type: 'spacing',
                orientation: 'horizontal',
                x1: nextLeftNode.x1,
                x2: leftNode.x1-leftNodeWidth,
                y: nextLeftNode.y,
                color: SPACING_GUIDE_COLOR,
                distance: Math.round(nextLeftNode.gap)
              });
              [leftNode, nextLeftNode].forEach(spacing => {
                newHighlightedObjects.push({
                  id: `spacing-${spacing.shape.id}`,
                  x: spacing.shapeX,
                  y: spacing.shapeY,
                  width: spacing.shapeWidth,
                  height: spacing.shapeHeight,
                  color: SPACING_GUIDE_COLOR
                });
              });
            }
          }
        }
      }
    });

    // Find equal spacing groups (vertical)
    const verticalSpacingGroups = new Map();
    spacingCandidates.vertical.forEach(candidate => {
      const roundedGap = Math.round(candidate.gap);
      if (!verticalSpacingGroups.has(roundedGap)) {
        verticalSpacingGroups.set(roundedGap, []);
      }
      verticalSpacingGroups.get(roundedGap).push(candidate);
    });

    // Add vertical spacing guides only for equal spacing (2+ objects at same distance)
    verticalSpacingGroups.forEach((group, distance) => {
      let spacingFound = false;
      let aboveNode = null;
      let belowNode = null;

      if (group.length >= 2) {
        aboveNode = group.filter(node => node.side === 'above')[0];
        belowNode = group.filter(node => node.side === 'below')[0];

        if(aboveNode != undefined && belowNode != undefined) {
          spacingFound = true;
          [aboveNode, belowNode].forEach(spacing => {
            newGuides.push({
              type: 'spacing',
              orientation: 'vertical',
              y1: spacing.y1,
              y2: spacing.y2,
              x: spacing.x,
              color: SPACING_GUIDE_COLOR,
              distance: Math.round(spacing.gap)
            });
            
            newHighlightedObjects.push({
              id: `spacing-${spacing.shape.id}`,
              x: spacing.shapeX,
              y: spacing.shapeY,
              width: spacing.shapeWidth,
              height: spacing.shapeHeight,
              color: SPACING_GUIDE_COLOR
            });
          });
        }
      } else if (group.length === 1) {
        // Single object - check if selection is between two objects with equal spacing
        const candidate = group[0];
        
        // Find if there's another object on the opposite side with same distance
        const oppositeSide = candidate.side === 'below' ? 'above' : 'below';
        const hasEqualOpposite = spacingCandidates.vertical.some(other => 
          other.side === oppositeSide && Math.abs(other.gap - candidate.gap) < 2 // There might be offset of 1px in distance
        );

        if (hasEqualOpposite) {
          spacingFound = true;
          newGuides.push({
            type: 'spacing',
            orientation: 'vertical',
            y1: candidate.y1,
            y2: candidate.y2,
            x: candidate.x,
            color: SPACING_GUIDE_COLOR,
            distance: Math.round(candidate.gap)
          });
          
          newHighlightedObjects.push({
            id: `spacing-${candidate.shape.id}`,
            x: candidate.shapeX,
            y: candidate.shapeY,
            width: candidate.shapeWidth,
            height: candidate.shapeHeight,
            color: SPACING_GUIDE_COLOR
          });
        } else {
          if(candidate.side === 'below') {
            belowNode = candidate;
          } else {
            aboveNode = candidate;
          }
        }
      }
        
      if(!spacingFound && group.length >= 1) {
        if(aboveNode == undefined && belowNode != undefined) {
          // Only below node exists - check if there's another object further below with same spacing pattern
          // Pattern: (Selection) --gap--> [belowNode] --gap--> [nextBelowNode?]
          const belowNodeHeight = belowNode.shapeHeight;
          const expectedNextGap = Math.round(belowNode.gap + belowNodeHeight + belowNode.gap);
          
          // Look for objects at the expected distance
          if(verticalSpacingGroups.has(expectedNextGap)) {
            const nextBelowCandidates = verticalSpacingGroups.get(expectedNextGap);
            const nextBelowNode = nextBelowCandidates.find(node => (node.side === 'below' && node.x >= belowNode.shapeX && node.x <= (belowNode.shapeX + belowNode.shapeWidth)));
            
            if(nextBelowNode != undefined) {
              // Found matching pattern - show spacing for both below nodes
              newGuides.push({
                type: 'spacing',
                orientation: 'vertical',
                y1: belowNode.y1,
                y2: belowNode.y2,
                x: belowNode.x,
                color: SPACING_GUIDE_COLOR,
                distance: Math.round(belowNode.gap)
              });

              newGuides.push({
                type: 'spacing',
                orientation: 'vertical',
                y1: belowNode.y2 + belowNodeHeight,
                y2: nextBelowNode.y2,
                x: nextBelowNode.x,
                color: SPACING_GUIDE_COLOR,
                distance: Math.round(nextBelowNode.gap)
              });

              [belowNode, nextBelowNode].forEach(spacing => {
                newHighlightedObjects.push({
                  id: `spacing-${spacing.shape.id}`,
                  x: spacing.shapeX,
                  y: spacing.shapeY,
                  width: spacing.shapeWidth,
                  height: spacing.shapeHeight,
                  color: SPACING_GUIDE_COLOR
                });
              });
            }
          }
        } else if(belowNode == undefined && aboveNode != undefined) {
          // Only above node exists - check if there's another object further above with same spacing pattern
          // Pattern: [nextAboveNode?] --gap--> [aboveNode] --gap--> (Selection)
          const aboveNodeHeight = aboveNode.shapeHeight;
          const expectedNextGap = Math.round(aboveNode.gap + aboveNodeHeight + aboveNode.gap);
          
          // Look for objects at the expected distance
          if(verticalSpacingGroups.has(expectedNextGap)) {
            const nextAboveCandidates = verticalSpacingGroups.get(expectedNextGap);
            const nextAboveNode = nextAboveCandidates.find(node => (node.side === 'above' && node.x >= aboveNode.shapeX && node.x <= (aboveNode.shapeX + aboveNode.shapeWidth)));
            
            if(nextAboveNode != undefined) {
              // Found matching pattern - show spacing for both above nodes
              newGuides.push({
                type: 'spacing',
                orientation: 'vertical',
                y1: aboveNode.y1,
                y2: aboveNode.y2,
                x: aboveNode.x,
                color: SPACING_GUIDE_COLOR,
                distance: Math.round(aboveNode.gap)
              });
              
              newGuides.push({
                type: 'spacing',
                orientation: 'vertical',
                y1: nextAboveNode.y1,
                y2: aboveNode.y1 - aboveNodeHeight,
                x: nextAboveNode.x,
                color: SPACING_GUIDE_COLOR,
                distance: Math.round(nextAboveNode.gap)
              });
              
              [aboveNode, nextAboveNode].forEach(spacing => {
                newHighlightedObjects.push({
                  id: `spacing-${spacing.shape.id}`,
                  x: spacing.shapeX,
                  y: spacing.shapeY,
                  width: spacing.shapeWidth,
                  height: spacing.shapeHeight,
                  color: SPACING_GUIDE_COLOR
                });
              });
            }
          }
        }
      }
    });

    setGuides(newGuides);
    setHighlightedObjects(newHighlightedObjects);
    setSelectedNodesBounds(selectedNodesBounds);
  }, [updateTrigger, selectedIds, allShapes, enabled, stageRef, canvasWidth, canvasHeight, canvasOffsetX, canvasOffsetY]);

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
        {/* Bounding boxes for rotated selected objects */}
        {selectedNodesBounds && selectedNodesBounds
          .filter(bound => bound.isRotated)
          .map((bound, idx) => (
            <Rect
              key={`rotated-bound-${idx}`}
              x={bound.x}
              y={bound.y}
              width={bound.width}
              height={bound.height}
              stroke={ROTATION_BOUND_COLOR}
              strokeWidth={1 / scale}
              dash={[4 / scale, 4 / scale]}
              fill="transparent"
              opacity={0.45}
            />
          ))
        }

        {/* Highlight boxes for aligned objects - RED BORDERS */}
        {highlightedObjects.map((obj, idx) => (
          <Rect
            key={`highlight-${obj.id || idx}`}
            x={obj.x}
            y={obj.y}
            width={obj.width}
            height={obj.height}
            stroke={obj.color}
            strokeWidth={1.5 / scale}
            fill="transparent"
            opacity={0.6}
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
                strokeWidth={1.2 / scale}
                opacity={0.75}
              />
            );
          } else if (guide.type === 'horizontal-solid') {
            return (
              <Line
                key={`guide-h-${idx}-${guide.position}`}
                points={[-stageWidth * 2, guide.position, stageWidth * 3, guide.position]}
                stroke={guide.color}
                strokeWidth={1.2 / scale}
                opacity={0.75}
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
                  strokeWidth={1.6 / scale}
                  opacity={0.9}
                />
              );
            } else if(guide.type === 'vertical-line-centre') {
              return (
                <Group key={`vline-centre-${idx}`}>
                  {/* Vertical line */}
                  <Line
                    points={[guide.position, guide.y1, guide.position, guide.y2]}
                    stroke={guide.color}
                    strokeWidth={1.6 / scale}
                    opacity={0.9}
                  />
                  {/* Dot at start position */}
                  <Circle
                    x={guide.position}
                    y={guide.y1}
                    radius={2.2 / scale}
                    fill={guide.color}
                    opacity={0.9}
                  />
                  {/* Dot at end position */}
                  <Circle
                    x={guide.position}
                    y={guide.y2}
                    radius={2.2 / scale}
                    fill={guide.color}
                    opacity={0.9}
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
                    radius={2.2 / scale}
                    fill={guide.color}
                    opacity={0.9}
                  />
                  {/* Dot at end position */}
                  <Circle
                    x={guide.x2}
                    y={guide.position}
                    radius={2.2 / scale}
                    fill={guide.color}
                    opacity={0.9}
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
                    strokeWidth={1 / scale}
                    opacity={0.6}
                  />
                  <Line
                    points={[guide.x1, midY - arrowSize, guide.x1, midY + arrowSize]}
                    stroke={guide.color}
                    strokeWidth={1 / scale}
                    opacity={0.6}
                  />
                  <Line
                    points={[guide.x2, midY - arrowSize, guide.x2, midY + arrowSize]}
                    stroke={guide.color}
                    strokeWidth={1 / scale}
                    opacity={0.6}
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
                    strokeWidth={1 / scale}
                    opacity={0.6}
                  />
                  <Line
                    points={[midX - arrowSize, guide.y1, midX + arrowSize, guide.y1]}
                    stroke={guide.color}
                    strokeWidth={1 / scale}
                    opacity={0.6}
                  />
                  <Line
                    points={[midX - arrowSize, guide.y2, midX + arrowSize, guide.y2]}
                    stroke={guide.color}
                    strokeWidth={1 / scale}
                    opacity={0.6}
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