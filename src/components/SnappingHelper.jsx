// SnappingHelper.js - Add this as a new file or at the top of CanvasArea.jsx

export const calculateSnapping = ({
  node,
  stage,
  allShapes,
  selectedIds,
  canvasWidth,
  canvasHeight,
  canvasOffsetX = 0,
  canvasOffsetY = 0,
  gridSize = 50,
  guides = [],
  snapThreshold = 8,
  enableGridSnap = true,
  enableGuideSnap = true,
  enableAlignmentSnap = true
}) => {
  const scale = stage.scaleX();
  const threshold = snapThreshold / scale;
  
  const box = node.getClientRect();
  const worldX1 = (box.x - stage.x()) / scale;
  const worldY1 = (box.y - stage.y()) / scale;
  const worldX2 = worldX1 + box.width / scale;
  const worldY2 = worldY1 + box.height / scale;
  const centerX = (worldX1 + worldX2) / 2;
  const centerY = (worldY1 + worldY2) / 2;
  
  let snapX = null;
  let snapY = null;
  
  // Canvas bounds
  const canvasCenterX = canvasOffsetX + canvasWidth / 2;
  const canvasCenterY = canvasOffsetY + canvasHeight / 2;
  const canvasLeft = canvasOffsetX;
  const canvasRight = canvasOffsetX + canvasWidth;
  const canvasTop = canvasOffsetY;
  const canvasBottom = canvasOffsetY + canvasHeight;
  
  if (enableAlignmentSnap) {
    // Snap to canvas center
    if (Math.abs(centerX - canvasCenterX) < threshold) {
      snapX = canvasCenterX - (centerX - worldX1);
    }
    if (Math.abs(centerY - canvasCenterY) < threshold) {
      snapY = canvasCenterY - (centerY - worldY1);
    }
    
    // Snap to canvas edges
    if (Math.abs(worldX1 - canvasLeft) < threshold) {
      snapX = canvasLeft;
    }
    if (Math.abs(worldX2 - canvasRight) < threshold) {
      snapX = canvasRight - (worldX2 - worldX1);
    }
    if (Math.abs(worldY1 - canvasTop) < threshold) {
      snapY = canvasTop;
    }
    if (Math.abs(worldY2 - canvasBottom) < threshold) {
      snapY = canvasBottom - (worldY2 - worldY1);
    }
    
    // Snap to other objects
    const otherShapes = allShapes.filter(s => !selectedIds.includes(s.id));
    otherShapes.forEach(shape => {
      const shapeNode = stage.findOne(`#${shape.id}`);
      if (!shapeNode) return;
      
      const sBox = shapeNode.getClientRect();
      const sWorldX1 = (sBox.x - stage.x()) / scale;
      const sWorldY1 = (sBox.y - stage.y()) / scale;
      const sWorldX2 = sWorldX1 + sBox.width / scale;
      const sWorldY2 = sWorldY1 + sBox.height / scale;
      const sCenterX = (sWorldX1 + sWorldX2) / 2;
      const sCenterY = (sWorldY1 + sWorldY2) / 2;
      
      // Vertical snapping
      if (snapX === null) {
        if (Math.abs(worldX1 - sWorldX1) < threshold) {
          snapX = sWorldX1;
        } else if (Math.abs(worldX2 - sWorldX2) < threshold) {
          snapX = sWorldX2 - (worldX2 - worldX1);
        } else if (Math.abs(centerX - sCenterX) < threshold) {
          snapX = sCenterX - (centerX - worldX1);
        }
      }
      
      // Horizontal snapping
      if (snapY === null) {
        if (Math.abs(worldY1 - sWorldY1) < threshold) {
          snapY = sWorldY1;
        } else if (Math.abs(worldY2 - sWorldY2) < threshold) {
          snapY = sWorldY2 - (worldY2 - worldY1);
        } else if (Math.abs(centerY - sCenterY) < threshold) {
          snapY = sCenterY - (centerY - worldY1);
        }
      }
    });
  }
  
  // Snap to ruler guides
  if (enableGuideSnap && guides && guides.length > 0) {
    guides.forEach(guide => {
      if (guide.type === 'h' && snapX === null) {
        // Vertical guide (horizontal position)
        if (Math.abs(worldX1 - guide.position) < threshold) {
          snapX = guide.position;
        } else if (Math.abs(worldX2 - guide.position) < threshold) {
          snapX = guide.position - (worldX2 - worldX1);
        } else if (Math.abs(centerX - guide.position) < threshold) {
          snapX = guide.position - (centerX - worldX1);
        }
      } else if (guide.type === 'v' && snapY === null) {
        // Horizontal guide (vertical position)
        if (Math.abs(worldY1 - guide.position) < threshold) {
          snapY = guide.position;
        } else if (Math.abs(worldY2 - guide.position) < threshold) {
          snapY = guide.position - (worldY2 - worldY1);
        } else if (Math.abs(centerY - guide.position) < threshold) {
          snapY = guide.position - (centerY - worldY1);
        }
      }
    });
  }
  
  // Snap to grid
  if (enableGridSnap && gridSize > 0) {
    if (snapX === null) {
      const gridX = Math.round((worldX1 - canvasOffsetX) / gridSize) * gridSize + canvasOffsetX;
      if (Math.abs(worldX1 - gridX) < threshold) {
        snapX = gridX;
      }
    }
    if (snapY === null) {
      const gridY = Math.round((worldY1 - canvasOffsetY) / gridSize) * gridSize + canvasOffsetY;
      if (Math.abs(worldY1 - gridY) < threshold) {
        snapY = gridY;
      }
    }
  }
  
  return {
    x: snapX !== null ? snapX : worldX1,
    y: snapY !== null ? snapY : worldY1,
    snapped: snapX !== null || snapY !== null
  };
};