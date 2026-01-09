import React, { useState, useEffect } from "react";

const Ruler = ({ stageRef, containerRef, cameraKey }) => {
  const [, forceUpdate] = useState(0);
  const [isReady, setIsReady] = useState(false);
  const [hoveredPos, setHoveredPos] = useState(null); // { x: number, y: number, type: 'h' | 'v' }
  
  const stage = stageRef?.current;
  const container = containerRef?.current;
  
  useEffect(() => {
    if (stage && container) {
      setIsReady(true);
    }
  }, [stage, container]);

  useEffect(() => {
    forceUpdate(v => v + 1);
  }, [cameraKey]);
  
  useEffect(() => {
    if (!stage || !isReady) return;
    
    let animFrame;
    const updateLoop = () => {
      forceUpdate(prev => prev + 1);
      animFrame = requestAnimationFrame(updateLoop);
    };
    
    const startUpdate = () => {
      if (animFrame) return;
      updateLoop();
    };
    
    const stopUpdate = () => {
      if (animFrame) {
        cancelAnimationFrame(animFrame);
        animFrame = null;
      }
      forceUpdate(prev => prev + 1);
    };
    
    stage.on('wheel', startUpdate);
    stage.on('dragstart', startUpdate);
    stage.on('dragend', stopUpdate);
    
    const handleMouseUp = () => stopUpdate();
    window.addEventListener('mouseup', handleMouseUp);
    
    return () => {
      if (animFrame) cancelAnimationFrame(animFrame);
      stage.off('wheel', startUpdate);
      stage.off('dragstart', startUpdate);
      stage.off('dragend', stopUpdate);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [stage, isReady]);
  
  if (!stage || !container || !isReady) {
    return null;
  }

  const scale = stage.scaleX();
  const position = stage.position();

  const RULER_SIZE = 18; // Reduced from 30 to 20
  const RULER_COLOR = "#f8f9fa";
  const TICK_COLOR = "#6c757d";
  const TEXT_COLOR = "#495057";
  const ORIGIN_COLOR = "#dc3545";
  const GUIDELINE_COLOR = "#0066cc";

  const containerRect = container.getBoundingClientRect();
  const screenWidth = containerRect.width;
  const screenHeight = containerRect.height;

  // World to screen conversion
  const worldToScreen = (worldX, worldY) => {
    return {
      x: worldX * scale + position.x,
      y: worldY * scale + position.y,
    };
  };

  // Screen to world conversion
  const screenToWorld = (screenX, screenY) => {
    return {
      x: (screenX - position.x) / scale,
      y: (screenY - position.y) / scale,
    };
  };

  // Canvas origin (0,0) in screen coordinates
  const canvasOriginScreen = worldToScreen(0, 0);

  // Determine tick spacing based on zoom
  const getTickSpacing = (scale) => {
    // Target: major ticks every 80-120 screen pixels
    const targetPixelSpacing = 100;
    const worldSpacing = targetPixelSpacing / scale;
    
    // Round to nice numbers: 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, etc.
    const magnitude = Math.pow(10, Math.floor(Math.log10(worldSpacing)));
    const normalized = worldSpacing / magnitude;
    
    let niceSpacing;
    if (normalized < 1.5) niceSpacing = 1;
    else if (normalized < 3.5) niceSpacing = 2;
    else if (normalized < 7) niceSpacing = 5;
    else niceSpacing = 10;
    
    return niceSpacing * magnitude;
  };

  const majorTickSpacing = getTickSpacing(scale);
  const minorTickSpacing = majorTickSpacing / 5;

  // Horizontal ruler ticks - show across entire screen
  const horizontalTicks = [];
  
  // Find visible range in world coordinates (not limited to canvas)
  const screenStart = 0;
  const screenEnd = screenWidth;
  const worldStart = screenToWorld(screenStart, 0).x;
  const worldEnd = screenToWorld(screenEnd, 0).x;
  
  // Align to grid (allow negative and beyond canvas)
  const tickStart = Math.floor(worldStart / minorTickSpacing) * minorTickSpacing;
  const tickEnd = Math.ceil(worldEnd / minorTickSpacing) * minorTickSpacing;

  for (let worldX = tickStart; worldX <= tickEnd; worldX += minorTickSpacing) {
    const screenPos = worldToScreen(worldX, 0);
    
    if (screenPos.x < 0 || screenPos.x > screenWidth) continue;

    const isMajor = Math.abs(worldX % majorTickSpacing) < 0.001;
    const tickHeight = isMajor ? 12 : 6; // Reduced from 15/8 to 12/6
    
    horizontalTicks.push(
      <line
        key={`h-tick-${worldX}`}
        x1={screenPos.x}
        y1={RULER_SIZE - tickHeight}
        x2={screenPos.x}
        y2={RULER_SIZE}
        stroke={TICK_COLOR}
        strokeWidth={1}
      />
    );

    if (isMajor) {
      horizontalTicks.push(
        <text
          key={`h-label-${worldX}`}
          x={screenPos.x}
          y={8} // Adjusted for smaller ruler
          fill={TEXT_COLOR}
          fontSize="9px" // Reduced from 10px
          fontFamily="-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
          textAnchor="start"
          dominantBaseline="middle"
        >
          {Math.round(worldX)}
        </text>
      );
    }
  }

  // Vertical ruler ticks - show across entire screen
  const verticalTicks = [];
  
  const screenTopStart = 0;
  const screenBottomEnd = screenHeight;
  const worldTopStart = screenToWorld(0, screenTopStart).y;
  const worldBottomEnd = screenToWorld(0, screenBottomEnd).y;
  
  // Align to grid (allow negative and beyond canvas)
  const tickTopStart = Math.floor(worldTopStart / minorTickSpacing) * minorTickSpacing;
  const tickBottomEnd = Math.ceil(worldBottomEnd / minorTickSpacing) * minorTickSpacing;

  for (let worldY = tickTopStart; worldY <= tickBottomEnd; worldY += minorTickSpacing) {
    const screenPos = worldToScreen(0, worldY);
    
    if (screenPos.y < 0 || screenPos.y > screenHeight) continue;

    const isMajor = Math.abs(worldY % majorTickSpacing) < 0.001;
    const tickWidth = isMajor ? 12 : 6; // Reduced from 15/8 to 12/6
    
    verticalTicks.push(
      <line
        key={`v-tick-${worldY}`}
        x1={RULER_SIZE - tickWidth}
        y1={screenPos.y}
        x2={RULER_SIZE}
        y2={screenPos.y}
        stroke={TICK_COLOR}
        strokeWidth={1}
      />
    );

    if (isMajor) {
      verticalTicks.push(
        <text
          key={`v-label-${worldY}`}
          x={10} // Adjusted for smaller ruler
          y={screenPos.y}
          fill={TEXT_COLOR}
          fontSize="9px" // Reduced from 10px
          fontFamily="-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
          textAnchor="start"
          dominantBaseline="middle"
          transform={`rotate(-90, 10, ${screenPos.y})`}
        >
          {Math.round(worldY)}
        </text>
      );
    }
  }

  // Origin markers (red lines at 0,0)
  const showHorizontalOrigin = canvasOriginScreen.x >= RULER_SIZE && canvasOriginScreen.x <= screenWidth;
  const showVerticalOrigin = canvasOriginScreen.y >= RULER_SIZE && canvasOriginScreen.y <= screenHeight;

  // Mouse handlers for rulers
  const handleHorizontalMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const screenX = e.clientX - rect.left;
    const world = screenToWorld(screenX, 0);
    
    // Show tooltip for any position, not just within canvas
    setHoveredPos({ x: screenX, canvasX: Math.round(world.x), type: 'h' });
  };

  const handleVerticalMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const screenY = e.clientY - rect.top;
    const world = screenToWorld(0, screenY);
    
    // Show tooltip for any position, not just within canvas
    setHoveredPos({ y: screenY, canvasY: Math.round(world.y), type: 'v' });
  };

  const handleMouseLeave = () => {
    setHoveredPos(null);
  };

  return (
    <>
      {/* Horizontal Ruler */}
      <div
        onMouseMove={handleHorizontalMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: `${RULER_SIZE}px`,
          backgroundColor: RULER_COLOR,
          borderBottom: '1px solid #dee2e6',
          zIndex: 100,
          overflow: 'visible', // Changed to visible so tooltip can show below
          cursor: 'crosshair'
        }}
      >
        <svg width="100%" height={RULER_SIZE} style={{ display: 'block' }}>
          {horizontalTicks}
          {showHorizontalOrigin && (
            <line
              x1={canvasOriginScreen.x}
              y1={0}
              x2={canvasOriginScreen.x}
              y2={RULER_SIZE}
              stroke={ORIGIN_COLOR}
              strokeWidth={2}
            />
          )}
          {hoveredPos?.type === 'h' && (
            <line
              x1={hoveredPos.x}
              y1={0}
              x2={hoveredPos.x}
              y2={RULER_SIZE}
              stroke={GUIDELINE_COLOR}
              strokeWidth={1}
              strokeDasharray="2,2"
            />
          )}
        </svg>
        
        {/* Tooltip */}
        {hoveredPos?.type === 'h' && (
          <div
            style={{
              position: 'absolute',
              left: `${hoveredPos.x}px`,
              top: `${RULER_SIZE + 5}px`, // Below the ruler
              transform: 'translateX(-50%)',
              backgroundColor: '#333',
              color: 'white',
              padding: '2px 6px',
              borderRadius: '3px',
              fontSize: '11px',
              fontFamily: 'monospace',
              pointerEvents: 'none',
              whiteSpace: 'nowrap',
              zIndex: 1000
            }}
          >
            {hoveredPos.canvasX} px
          </div>
        )}
      </div>

      {/* Vertical Ruler */}
      <div
        onMouseMove={handleVerticalMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: `${RULER_SIZE}px`,
          height: '100%',
          backgroundColor: RULER_COLOR,
          borderRight: '1px solid #dee2e6',
          zIndex: 100,
          overflow: 'visible', // Changed from 'hidden' to 'visible'
          cursor: 'crosshair'
        }}
      >
        <svg width={RULER_SIZE} height="100%" style={{ display: 'block' }}>
          {verticalTicks}
          {showVerticalOrigin && (
            <line
              x1={0}
              y1={canvasOriginScreen.y}
              x2={RULER_SIZE}
              y2={canvasOriginScreen.y}
              stroke={ORIGIN_COLOR}
              strokeWidth={2}
            />
          )}
          {hoveredPos?.type === 'v' && (
            <line
              x1={0}
              y1={hoveredPos.y}
              x2={RULER_SIZE}
              y2={hoveredPos.y}
              stroke={GUIDELINE_COLOR}
              strokeWidth={1}
              strokeDasharray="2,2"
            />
          )}
        </svg>
        
        {/* Tooltip */}
        {hoveredPos?.type === 'v' && (
          <div
            style={{
              position: 'absolute',
              left: `${RULER_SIZE + 5}px`, // Move to the right of the ruler
              top: `${hoveredPos.y}px`,
              transform: 'translateY(-50%)',
              backgroundColor: '#333',
              color: 'white',
              padding: '2px 6px',
              borderRadius: '3px',
              fontSize: '11px',
              fontFamily: 'monospace',
              pointerEvents: 'none',
              whiteSpace: 'nowrap',
              zIndex: 40 // Increased from 102 to 1000
            }}
          >
            {hoveredPos.canvasY} px
          </div>
        )}
      </div>

      {/* Crosshair Guidelines (full screen) */}
      {hoveredPos && (
        <svg
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            zIndex: 99
          }}
        >
          {hoveredPos.type === 'h' && (
            <line
              x1={hoveredPos.x}
              y1={RULER_SIZE}
              x2={hoveredPos.x}
              y2={screenHeight}
              stroke={GUIDELINE_COLOR}
              strokeWidth={1}
              strokeDasharray="4,4"
              opacity={0.5}
            />
          )}
          {hoveredPos.type === 'v' && (
            <line
              x1={RULER_SIZE}
              y1={hoveredPos.y}
              x2={screenWidth}
              y2={hoveredPos.y}
              stroke={GUIDELINE_COLOR}
              strokeWidth={1}
              strokeDasharray="4,4"
              opacity={0.5}
            />
          )}
        </svg>
      )}

      {/* Corner Square */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: `${RULER_SIZE}px`,
          height: `${RULER_SIZE}px`,
          backgroundColor: RULER_COLOR,
          borderRight: '1px solid #dee2e6',
          borderBottom: '1px solid #dee2e6',
          zIndex: 100,
          pointerEvents: 'none',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M2 2L14 14M14 2L2 14" stroke="#6c757d" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
      </div>
    </>
  );
};

export default Ruler;