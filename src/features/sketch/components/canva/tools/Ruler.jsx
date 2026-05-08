import React, { useState, useEffect } from "react";
import { ruler as R } from '@/theme/colors';

const Ruler = ({ stageRef, containerRef, cameraKey, guides, setGuides, unit = "px" }) => {
  const [, forceUpdate] = useState(0);
  const [isReady, setIsReady] = useState(false);
  const [hoveredPos, setHoveredPos] = useState(null);
  const [cursorPos, setCursorPos] = useState(null);
  const [draggingGuide, setDraggingGuide] = useState(null);
  const [contextMenu, setContextMenu] = useState(null); // { x, y, guideId }
  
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

  useEffect(() => {
    if (!draggingGuide || !stage) return;
    
    const handleGuideMouseMove = (e) => {
      const guide = guides.find(g => g.id === draggingGuide);
      if (!guide) return;

      const pointer = stage.getPointerPosition();
      if (!pointer) return;

      const scale = stage.scaleX();
      const position = stage.position();
      const worldX = (pointer.x - position.x) / scale;
      const worldY = (pointer.y - position.y) / scale;
      
      setGuides(prev => prev.map(g => 
        g.id === draggingGuide 
          ? { ...g, position: guide.type === 'h' ? worldX : worldY }
          : g
      ));
    };

    const handleGuideMouseUp = () => {
      setDraggingGuide(null);
    };
    
    window.addEventListener('mousemove', handleGuideMouseMove);
    window.addEventListener('mouseup', handleGuideMouseUp);
    
    return () => {
      window.removeEventListener('mousemove', handleGuideMouseMove);
      window.removeEventListener('mouseup', handleGuideMouseUp);
    };
  }, [draggingGuide, guides, stage]);

  // Track cursor position - MOVED BEFORE early return
  useEffect(() => {
    if (!stage || !container || !isReady) return;

    const screenToWorld = (screenX, screenY) => {
      const scale = stage.scaleX();
      const position = stage.position();
      return {
        x: (screenX - position.x) / scale,
        y: (screenY - position.y) / scale,
      };
    };

    const handleStageMouseMove = () => {
      const pointer = stage.getPointerPosition();
      if (!pointer) return;
      
      const world = screenToWorld(pointer.x, pointer.y);
      setCursorPos({ screen: pointer, world });
    };

    stage.on('mousemove', handleStageMouseMove);
    stage.on('mouseenter', handleStageMouseMove);
    stage.on('mouseleave', () => setCursorPos(null));

    return () => {
      stage.off('mousemove', handleStageMouseMove);
      stage.off('mouseenter', handleStageMouseMove);
      stage.off('mouseleave');
    };
  }, [stage, container, isReady]);

  // Close context menu on click outside
  useEffect(() => {
    if (!contextMenu) return;
    
    const handleClickOutside = () => setContextMenu(null);
    document.addEventListener('click', handleClickOutside);
    
    return () => document.removeEventListener('click', handleClickOutside);
  }, [contextMenu]);
  
  if (!stage || !container || !isReady) {
    return null;
  }

  const scale = stage.scaleX();
  const position = stage.position();

  const RULER_SIZE = 18;
  const RULER_COLOR = R.background;
  const TICK_COLOR = R.tick;
  const TEXT_COLOR = R.text;
  const ORIGIN_COLOR = R.origin;
  const GUIDELINE_COLOR = R.guideline;
  const GUIDE_COLOR = R.guide;
  const CURSOR_INDICATOR_COLOR = R.cursor;

  const containerRect = container.getBoundingClientRect();
  const screenWidth = containerRect.width;
  const screenHeight = containerRect.height;

  const worldToScreen = (worldX, worldY) => {
    return {
      x: worldX * scale + position.x,
      y: worldY * scale + position.y,
    };
  };

  const screenToWorld = (screenX, screenY) => {
    return {
      x: (screenX - position.x) / scale,
      y: (screenY - position.y) / scale,
    };
  };

  const canvasOriginScreen = worldToScreen(0, 0);

  const DPI = 96;
  const toUnit = (px) => {
    if (unit === "px") return px;
    if (unit === "in") return px / DPI;
    if (unit === "cm") return (px / DPI) * 2.54;
    if (unit === "mm") return (px / DPI) * 25.4;
    return px;
  };

  const fromUnit = (val) => {
    if (unit === "px") return val;
    if (unit === "in") return val * DPI;
    if (unit === "cm") return (val / 2.54) * DPI;
    if (unit === "mm") return (val / 25.4) * DPI;
    return val;
  };

  const getTickSpacing = (scale) => {
    const targetPixelSpacing = 80; // Slightly tighter for units
    const worldSpacingPx = targetPixelSpacing / scale;
    const worldSpacingUnit = toUnit(worldSpacingPx);
    
    const magnitude = Math.pow(10, Math.floor(Math.log10(worldSpacingUnit)));
    const normalized = worldSpacingUnit / magnitude;
    
    let niceSpacingUnit;
    if (normalized < 1.5) niceSpacingUnit = 1;
    else if (normalized < 3.5) niceSpacingUnit = 2;
    else if (normalized < 7) niceSpacingUnit = 5;
    else niceSpacingUnit = 10;
    
    const majorUnit = niceSpacingUnit * magnitude;
    return {
        px: fromUnit(majorUnit),
        unit: majorUnit
    };
  };

  const tickResult = getTickSpacing(scale);
  const majorTickSpacing = tickResult.px;
  const majorUnitValue = tickResult.unit;
  const minorTickSpacing = majorTickSpacing / 5;

  // Horizontal ruler ticks
  const horizontalTicks = [];
  const screenStart = 0;
  const screenEnd = screenWidth;
  const worldStart = screenToWorld(screenStart, 0).x;
  const worldEnd = screenToWorld(screenEnd, 0).x;
  
  const hStartIndex = Math.floor(worldStart / minorTickSpacing);
  const hEndIndex = Math.ceil(worldEnd / minorTickSpacing);

  for (let i = hStartIndex; i <= hEndIndex; i++) {
    const worldX = i * minorTickSpacing;
    const screenPos = worldToScreen(worldX, 0);
    
    if (screenPos.x < 0 || screenPos.x > screenWidth) continue;

    const isMajor = i % 5 === 0;
    const tickHeight = isMajor ? 12 : 6;
    
    horizontalTicks.push(
      <line
        key={`h-tick-${i}`}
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
          key={`h-label-${i}`}
          x={screenPos.x + 2}
          y={8}
          fill={TEXT_COLOR}
          fontSize="9px"
          fontFamily="-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
          textAnchor="start"
          dominantBaseline="middle"
        >
          {parseFloat(toUnit(worldX).toFixed(2))}
        </text>
      );
    }
  }

  // Vertical ruler ticks
  const verticalTicks = [];
  const screenTopStart = 0;
  const screenBottomEnd = screenHeight;
  const worldTopStart = screenToWorld(0, screenTopStart).y;
  const worldBottomEnd = screenToWorld(0, screenBottomEnd).y;
  
  const vStartIndex = Math.floor(worldTopStart / minorTickSpacing);
  const vEndIndex = Math.ceil(worldBottomEnd / minorTickSpacing);

  for (let i = vStartIndex; i <= vEndIndex; i++) {
    const worldY = i * minorTickSpacing;
    const screenPos = worldToScreen(0, worldY);
    
    if (screenPos.y < 0 || screenPos.y > screenHeight) continue;

    const isMajor = i % 5 === 0;
    const tickWidth = isMajor ? 12 : 6;
    
    verticalTicks.push(
      <line
        key={`v-tick-${i}`}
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
          key={`v-label-${i}`}
          x={10}
          y={screenPos.y}
          fill={TEXT_COLOR}
          fontSize="9px"
          fontFamily="-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
          textAnchor="start"
          dominantBaseline="middle"
          transform={`rotate(-90, 10, ${screenPos.y})`}
        >
          {parseFloat(toUnit(worldY).toFixed(2))}
        </text>
      );
    }
  }

  const showHorizontalOrigin = canvasOriginScreen.x >= RULER_SIZE && canvasOriginScreen.x <= screenWidth;
  const showVerticalOrigin = canvasOriginScreen.y >= RULER_SIZE && canvasOriginScreen.y <= screenHeight;

  // Click on ruler to create guide
  const handleRulerClick = (e, type) => {
    const rect = e.currentTarget.getBoundingClientRect();
    
    if (type === 'h') {
      const screenX = e.clientX - rect.left;
      const world = screenToWorld(screenX, 0);
      setGuides(prev => [...prev, { id: Date.now(), type: 'h', position: world.x }]);
    } else {
      const screenY = e.clientY - rect.top;
      const world = screenToWorld(0, screenY);
      setGuides(prev => [...prev, { id: Date.now(), type: 'v', position: world.y }]);
    }
  };

  // Drag guide
  const handleGuideMouseDown = (e, guide) => {
    e.stopPropagation();
    setDraggingGuide(guide.id);
    setContextMenu(null); // Close context menu when dragging
  };

  // Right-click on guide to show context menu
  const handleGuideContextMenu = (e, guide) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      guideId: guide.id,
      isLocked: guide.locked || false
    });
  };

  // Context menu actions
  const toggleLockGuide = (guideId) => {
    setGuides(prev => prev.map(g => 
      g.id === guideId ? { ...g, locked: !g.locked } : g
    ));
    setContextMenu(null);
  };

  const deleteGuide = (guideId) => {
    setGuides(prev => prev.filter(g => g.id !== guideId));
    setContextMenu(null);
  };

  const deleteAllGuides = () => {
    setGuides([]);
    setContextMenu(null);
  };

  // Delete guide (double-click)
  const handleGuideDoubleClick = (guideId) => {
    setGuides(prev => prev.filter(g => g.id !== guideId));
  };

  const handleHorizontalMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const screenX = e.clientX - rect.left;
    const world = screenToWorld(screenX, 0);
    setHoveredPos({ x: screenX, canvasX: toUnit(world.x), type: 'h' });
  };

  const handleVerticalMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const screenY = e.clientY - rect.top;
    const world = screenToWorld(0, screenY);
    setHoveredPos({ y: screenY, canvasY: toUnit(world.y), type: 'v' });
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
        onClick={(e) => handleRulerClick(e, 'h')}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: `${RULER_SIZE}px`,
          backgroundColor: RULER_COLOR,
          borderBottom: `1px solid ${R.border}`,
          zIndex: 100,
          overflow: 'visible',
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
          {/* Cursor indicator on horizontal ruler */}
          {cursorPos && cursorPos.screen.x >= RULER_SIZE && (
            <rect
              x={cursorPos.screen.x - 1}
              y={0}
              width={2}
              height={RULER_SIZE}
              fill={CURSOR_INDICATOR_COLOR}
              opacity={0.5}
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
        
        {hoveredPos?.type === 'h' && (
          <div
            style={{
              position: 'absolute',
              left: `${hoveredPos.x}px`,
              top: `${RULER_SIZE + 5}px`,
              transform: 'translateX(-50%)',
              backgroundColor: R.tooltipBg,
              color: R.tooltipText,
              padding: '2px 6px',
              borderRadius: '3px',
              fontSize: '11px',
              fontFamily: 'monospace',
              pointerEvents: 'none',
              whiteSpace: 'nowrap',
              zIndex: 1000
            }}
          >
            {parseFloat(hoveredPos.canvasX.toFixed(2))} {unit}
          </div>
        )}
      </div>

      {/* Vertical Ruler */}
      <div
        onMouseMove={handleVerticalMouseMove}
        onMouseLeave={handleMouseLeave}
        onClick={(e) => handleRulerClick(e, 'v')}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: `${RULER_SIZE}px`,
          height: '100%',
          backgroundColor: RULER_COLOR,
          borderRight: `1px solid ${R.border}`,
          zIndex: 100,
          overflow: 'visible',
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
          {/* Cursor indicator on vertical ruler */}
          {cursorPos && cursorPos.screen.y >= RULER_SIZE && (
            <rect
              x={0}
              y={cursorPos.screen.y - 1}
              width={RULER_SIZE}
              height={2}
              fill={CURSOR_INDICATOR_COLOR}
              opacity={0.5}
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
        
        {hoveredPos?.type === 'v' && (
          <div
            style={{
              position: 'absolute',
              left: `${RULER_SIZE + 5}px`,
              top: `${hoveredPos.y}px`,
              transform: 'translateY(-50%)',
              backgroundColor: R.tooltipBg,
              color: R.tooltipText,
              padding: '2px 6px',
              borderRadius: '3px',
              fontSize: '11px',
              fontFamily: 'monospace',
              pointerEvents: 'none',
              whiteSpace: 'nowrap',
              zIndex: 1000
            }}
          >
            {parseFloat(hoveredPos.canvasY.toFixed(2))} {unit}
          </div>
        )}
      </div>

      {/* Persistent Guide Lines - Only show when ruler is visible */}
      <svg
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          zIndex: 30
        }}
      >
        {guides.map(guide => {
          const screenPos = guide.type === 'h' 
            ? worldToScreen(guide.position, 0).x 
            : worldToScreen(0, guide.position).y;
          
          const isLocked = guide.locked || false;
          
          return (
            <g key={guide.id}>
              {guide.type === 'h' ? (
                <>
                  <line
                    x1={screenPos}
                    y1={RULER_SIZE}
                    x2={screenPos}
                    y2={screenHeight}
                    stroke={isLocked ? R.lockedGuide : GUIDE_COLOR}
                    strokeWidth={1}
                    strokeDasharray="4,4"
                  />
                  <rect
                    x={screenPos - 4}
                    y={RULER_SIZE}
                    width={8}
                    height={screenHeight}
                    fill="transparent"
                    style={{ 
                      pointerEvents: 'all', 
                      cursor: isLocked ? 'not-allowed' : 'ew-resize' 
                    }}
                    onMouseDown={(e) => !isLocked && handleGuideMouseDown(e, guide)}
                    onContextMenu={(e) => handleGuideContextMenu(e, guide)}
                    onDoubleClick={() => !isLocked && handleGuideDoubleClick(guide.id)}
                  />
                </>
              ) : (
                <>
                  <line
                    x1={RULER_SIZE}
                    y1={screenPos}
                    x2={screenWidth}
                    y2={screenPos}
                    stroke={isLocked ? R.lockedGuide : GUIDE_COLOR}
                    strokeWidth={1}
                    strokeDasharray="4,4"
                  />
                  <rect
                    x={RULER_SIZE}
                    y={screenPos - 4}
                    width={screenWidth}
                    height={8}
                    fill="transparent"
                    style={{ 
                      pointerEvents: 'all', 
                      cursor: isLocked ? 'not-allowed' : 'ns-resize' 
                    }}
                    onMouseDown={(e) => !isLocked && handleGuideMouseDown(e, guide)}
                    onContextMenu={(e) => handleGuideContextMenu(e, guide)}
                    onDoubleClick={() => !isLocked && handleGuideDoubleClick(guide.id)}
                  />
                </>
              )}
            </g>
          );
        })}
      </svg>

      {/* Hover Guidelines */}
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
          borderRight: `1px solid ${R.border}`,
          borderBottom: `1px solid ${R.border}`,
          zIndex: 101,
          pointerEvents: 'none',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M2 2L14 14M14 2L2 14" stroke={R.tick} strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
      </div>

      {/* Context Menu */}
      {contextMenu && (
        <div
          style={{
            position: 'fixed',
            left: `${contextMenu.x}px`,
            top: `${contextMenu.y}px`,
            backgroundColor: R.contextMenuBg,
            border: `1px solid ${R.border}`,
            borderRadius: '4px',
            boxShadow: `0 2px 8px ${R.border}`,
            zIndex: 1000,
            minWidth: '200px',
            padding: '4px 0',
            fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            style={{
              padding: '8px 16px',
              cursor: 'pointer',
              fontSize: '14px',
              color: R.menuText,
              transition: 'background-color 0.15s'
            }}
            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = R.menuHover}
            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
            onClick={() => toggleLockGuide(contextMenu.guideId)}
          >
            {contextMenu.isLocked ? '🔓 Unlock guideline' : '🔒 Lock guideline'}
          </div>
          <div
            style={{
              padding: '8px 16px',
              cursor: 'pointer',
              fontSize: '14px',
              color: R.menuText,
              transition: 'background-color 0.15s'
            }}
            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = R.menuHover}
            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
            onClick={() => deleteGuide(contextMenu.guideId)}
          >
            🗑️ Delete guideline
          </div>
          <div
            style={{
              borderTop: `1px solid ${R.border}`,
              margin: '4px 0'
            }}
          />
          <div
            style={{
              padding: '8px 16px',
              cursor: 'pointer',
              fontSize: '14px',
              color: R.origin,
              transition: 'background-color 0.15s'
            }}
            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = R.menuHover}
            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
            onClick={deleteAllGuides}
          >
            🗑️ Delete all guidelines
          </div>
        </div>
      )}
    </>
  );
};

export default Ruler;