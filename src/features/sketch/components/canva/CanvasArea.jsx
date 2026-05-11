import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import Konva from "konva";
import { Stage, Layer, Rect, Transformer, Group, Line, Circle, Text, Image } from "react-konva";
import useImage from "use-image";
import { formatNumber, fromPx } from "./CanvasSettings";
import { ShapeContextMenu, TransformPanel } from '../toolbar';
import { ResizeTooltip, useMessageBox } from '@/components/ui';
import { 
  KonvaShapeRenderer, 
  sceneGraphToRenderTree, 
  getGroupNodes,
  getTopLevelGroup, 
  updateGroupTransform, 
  updateNodeTransform, 
  removeNodeFromSceneGraph, 
  updateNodeProperties, 
  groupSelectedNodes, 
  ungroupOneLevel, 
  addNodeToSceneGraph 
} from '@/utils';
import { 
  Selection,
  useSelection, 
  Ruler, 
  Grid, 
  AlignmentGuides, 
  createSnapContext, 
  computeSnapOffset, 
  SNAP_CONFIG, 
  collectAlignmentPositions 
} from './tools';
import { brand, canvas as C } from '@/theme/colors';

// SciSketch Imports
import {
  computeAllSectionLayouts,
  getSectionInsertionIntent,
  computeResizeHandles,
  applyHandleResize,
  calculateColWidth,
  calculateRowHeight,
  GAP,
  SectionNode,
  TitleNode,
  ImageNode,
  TextNode,
  ResizeHandle,
  InPlaceEditor,
  FloatingContentMenu
} from '@/features/poster';

const POSTER_COMPONENT_MIME = "application/x-scisketch-component";
const GAP_REDUCER = 0.5; // Gap is reduced to half for titles

//  Theme Colours (from centralized theme) 
const SELECTION_FILL          = C.selectionFill;
const SELECTION_STROKE        = C.selectionStroke;
const CANVAS_BORDER_GREEN     = C.borderGreen;
const ANCHOR_GREEN            = C.anchorGreen;
const TRANSFORMER_PRIMARY     = C.transformerPrimary;
const TRANSFORMER_GROUP       = C.transformerGroup;
const TRANSFORMER_GROUP_DARK  = C.transformerGroupDark;
const TRANSFORMER_ACCENT      = C.transformerAccent;
const ANCHOR_WHITE            = C.anchorWhite;
const INNER_STROKE_WHITE      = C.innerStrokeWhite;

const ROTATE_CURSOR = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'><path d='M4,20 Q16,6 28,20' fill='none' stroke='black' stroke-width='2'/><path d='M4,20 L8,12 L11,18 Z' fill='black'/><path d='M28,20 L24,12 L21,18 Z' fill='black'/></svg>\") 16 16, auto";
const DPI = 96;

// --- Pure Utility Functions ---

const pointerToWorld = (stage, pointer) => {
  if (!pointer) return null;
  const scaleX = stage.scaleX() || 1;
  const scaleY = stage.scaleY() || 1;
  return {
    x: (pointer.x - stage.x()) / scaleX,
    y: (pointer.y - stage.y()) / scaleY,
  };
};

const getRootGroup = (groupID, groupIdVsParentMap) => {
  let current = groupID;
  while (groupIdVsParentMap[current] != null) {
    current = groupIdVsParentMap[current];
  }
  return current;
};

const getDistanceToRect = (p, r) => {
    const dx = Math.max(r.x - p.x, 0, p.x - (r.x + r.width));
    const dy = Math.max(r.y - p.y, 0, p.y - (r.y + r.height));
    return Math.sqrt(dx * dx + dy * dy);
};

const areLayoutStatesEqual = (left, right) => {
  if (left === right) return true;
  const leftState = left || {};
  const rightState = right || {};
  const leftKeys = Object.keys(leftState).sort();
  const rightKeys = Object.keys(rightState).sort();
  if (leftKeys.length !== rightKeys.length) return false;

  for (let index = 0; index < leftKeys.length; index += 1) {
    const leftKey = leftKeys[index];
    const rightKey = rightKeys[index];
    if (leftKey !== rightKey) return false;

    const leftNode = leftState[leftKey] || {};
    const rightNode = rightState[rightKey] || {};
    if (
      leftNode.row !== rightNode.row ||
      leftNode.col !== rightNode.col ||
      leftNode.rowSpan !== rightNode.rowSpan ||
      leftNode.colSpan !== rightNode.colSpan
    ) {
      return false;
    }
  }

  return true;
};

const summarizeLayoutState = (layoutState) => {
  const entries = Object.entries(layoutState || {});
  return {
    count: entries.length,
    sample: entries.slice(0, 4).map(([id, node]) => ({
      id,
      row: node?.row,
      col: node?.col,
      rowSpan: node?.rowSpan,
      colSpan: node?.colSpan,
    })),
  };
};

const findCaptionTargetImageId = (parentNode, renderedParent, canvasPos) => {
    if (!parentNode || !renderedParent) return null;
    const bodyBounds = getPosterBlockBodyBounds(parentNode, renderedParent);
    const contentLayoutState = parentNode.properties?.contentLayoutState || {};
    
    let bestImageId = null;
    let minDistance = Infinity;

    Object.entries(contentLayoutState).forEach(([childId, pos]) => {
        const childNode = parentNode.children.map(id => parentNode.sceneGraph?.nodes?.[id]).find(n => n?.id === childId);
        if (childNode?.subType === 'imageContainer') {
            const colWidth = calculateColWidth(bodyBounds.width, parentNode.properties?.contentNumCols || 1, parentNode.properties?.contentMargin || 0);
            const rowHeight = calculateRowHeight(bodyBounds.height, parentNode.properties?.contentNumRows || 1, parentNode.properties?.contentMargin || 0);
            const gap = parentNode.properties?.contentMargin || 0;
            
            const rect = {
                x: renderedParent.x + bodyBounds.x + pos.col * (colWidth + gap),
                y: renderedParent.y + bodyBounds.y + pos.row * (rowHeight + gap),
                width: pos.colSpan * colWidth + (pos.colSpan - 1) * gap,
                height: pos.rowSpan * rowHeight + (pos.rowSpan - 1) * gap
            };
            
            const dist = getDistanceToRect(canvasPos, rect);
            if (dist < minDistance) {
                minDistance = dist;
                bestImageId = childId;
            }
        }
    });
    return bestImageId;
};

const dataTransferHasPosterComponent = (dt) => {
    return dt.types.includes(POSTER_COMPONENT_MIME) || dt.types.includes("application/json");
};

const readComponentTypeFromMime = (dt) => {
  const encodedType = dt.types.find((type) => type.startsWith("application/x-scisketch-type-"));
  if (encodedType) return encodedType.replace("application/x-scisketch-type-", "");

  const posterType = dt.types.find(t => t.startsWith(POSTER_COMPONENT_MIME + ";type="));
  if (posterType) return posterType.split('=')[1];

  const payload = readPosterComponentDrop(dt);
  return payload?.componentType || null;
};

const readPosterComponentDrop = (dataTransfer) => {
    const raw = dataTransfer.getData(POSTER_COMPONENT_MIME) || dataTransfer.getData("application/json");
    if (!raw) return null;
    try {
      const payload = JSON.parse(raw);
      return payload?.kind === "poster-component" ? payload : null;
    } catch {
      return null;
    }
};

const getDropWorldPosition = (stage, e) => {
    if (!stage) return null;
    stage.setPointersPositions(e);
    const pointer = stage.getPointerPosition();
    if (!pointer) return null;
    const transform = stage.getAbsoluteTransform().copy();
    transform.invert();
    return transform.point(pointer);
};

// --- Sub-components ---

const CanvasBackgroundImage = ({ url, width, height, x, y }) => {
  const [image] = useImage(url, 'anonymous');
  if (!image) return null;
  return (
    <Image 
      image={image} 
      width={width} 
      height={height} 
      x={x} 
      y={y} 
      listening={false} 
      name="export-ignore-but-maybe-not" 
    />
  );
};

const RenderShape = React.memo(({
  shape,
  isSelected,
  isDragging,
  isSelectedInGroup,
  handlers,
  onHover,
  onUnhover,
  onContextMenu,
  updateSelection,
  groupIdVsParentMap
}) => {
  const { handleDragStart, handleDragMove, handleDragEnd, handleTransform, handleTransformStart, handleTransformEnd } = handlers;
  
  const { name, fill, ...shapeWithoutFill } = shape;

  const commonProps = {
    id: shape.id,
    name: "selectable",
    objectName: name,
    ...shapeWithoutFill,
    ...(typeof fill === "string" && { fill }),
    draggable: !shape.properties?.locked && !isSelectedInGroup,
    shadowForStrokeEnabled: false,

    onDragStart: (e) => !isSelectedInGroup && handleDragStart(e, shape.id),
    onDragMove: (e) => !isSelectedInGroup && handleDragMove(e, shape.id),
    onDragEnd: () => !isSelectedInGroup && handleDragEnd(),
    
    onTransformStart: () => handleTransformStart(),
    onTransform: (e) => handleTransform(e, shape.id),
    onTransformEnd: () => handleTransformEnd(),
    
    onClick: (e) => {
      const isMulti = e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey;
      updateSelection((s) => {
        const rootId = getRootGroup(shape.id, groupIdVsParentMap);
        if (!isMulti) {
          s.set(isSelectedInGroup ? rootId : shape.id);
        } else {
          s.toggle(isSelectedInGroup ? rootId : shape.id);
        }
      });
    },

    onMouseEnter: (e) => onHover(shape, isSelectedInGroup, e.target),
    onMouseLeave: onUnhover,
    onContextMenu: (e) => onContextMenu(e, shape.id, isSelectedInGroup)
  };

  return KonvaShapeRenderer.render(shape, commonProps);
});

const RenderGroup = React.memo(({
  group,
  selectedIds,
  selectedGroupId,
  isDragging,
  handlers,
  groupIdVsParentMap,
  onHover,
  onUnhover,
  onContextMenu,
  updateSelection,
  renderShape
}) => {
  const { handleDragStart, handleDragMove, handleDragEnd, handleTransform, handleTransformStart, handleTransformEnd } = handlers;

  return (
    <Group
      key={group.id}
      id={group.id}
      name="selectable"
      x={group.transform?.x || 0}
      y={group.transform?.y || 0}
      rotation={group.transform?.rotation || 0}
      scaleX={group.transform?.scaleX || 1}
      scaleY={group.transform?.scaleY || 1}
      draggable={!group.properties?.locked}
      onDragStart={(e) => handleDragStart(e, group.id, "group")}
      onDragMove={(e) => handleDragMove(e, group.id, "group")}
      onDragEnd={() => handleDragEnd()}
      onTransformStart={() => handleTransformStart()}
      onTransform={(e) => handleTransform(e, group.id, "group")}
      onTransformEnd={() => handleTransformEnd()}
      onClick={(e) => {
        const isMulti = e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey;
        updateSelection((s) => {
          const rootId = getRootGroup(group.id, groupIdVsParentMap);
          if (!isMulti) s.set(rootId);
          else s.toggle(rootId);
        });
      }}
      onMouseEnter={(e) => onHover(group, false, e.target, true)}
      onMouseLeave={onUnhover}
      onContextMenu={(e) => onContextMenu(e, group.id, false)}
    >
      {group.children.map((child) => {
        if (child.type === 'group') {
          groupIdVsParentMap[child.id] = group.id;
          return <RenderGroup 
            key={child.id}
            group={child}
            selectedIds={selectedIds}
            selectedGroupId={selectedGroupId}
            isDragging={isDragging}
            handlers={handlers}
            groupIdVsParentMap={groupIdVsParentMap}
            onHover={onHover}
            onUnhover={onUnhover}
            onContextMenu={onContextMenu}
            updateSelection={updateSelection}
            renderShape={renderShape}
          />;
        } else {
          groupIdVsParentMap[child.shape.id] = group.id;
          return renderShape(child.shape, group.id);
        }
      })}
    </Group>
  );
});

const getPosterBlockBodyBounds = (node, renderedLayout) => {
  const headerHeight = node.subType === 'title' ? 0 : (node.properties?.headerHeight || 60);
  const contentMargin = node.properties?.contentMargin ?? 0;
  return {
    x: contentMargin,
    y: headerHeight + contentMargin,
    width: Math.max(0, renderedLayout.width - 2 * contentMargin),
    height: Math.max(0, renderedLayout.height - headerHeight - 2 * contentMargin)
  };
};

const getRenderedPosterBlockBoundsForLayout = (node, renderedLayout, posterGap, totalCols) => {
  if (!node || !renderedLayout) return renderedLayout;

  const nextLayout = { ...renderedLayout };

  if (node.subType === 'title') {
    const isTopLeftMost = nextLayout.col === 0 && nextLayout.row === 0;
    const isRightMost = nextLayout.col + nextLayout.colSpan >= (totalCols || 1);

    if (isTopLeftMost) {
      nextLayout.x -= posterGap;
      nextLayout.y -= posterGap;
      nextLayout.width += posterGap;
      if (isRightMost) nextLayout.width += posterGap;
      else nextLayout.width += posterGap / 2;
      nextLayout.height += posterGap;
      nextLayout.height += posterGap / 2;
    } else {
      nextLayout.x -= posterGap / 2;
      nextLayout.y -= posterGap / 2;
      nextLayout.width += posterGap;
      nextLayout.height += posterGap;
    }
  }

  const sectionGap = node.properties?.sectionGap;
  if (sectionGap !== undefined) {
    const adjustment = (sectionGap - posterGap) / 2;
    nextLayout.x += adjustment;
    nextLayout.y += adjustment;
    nextLayout.width = Math.max(0, nextLayout.width - 2 * adjustment);
    nextLayout.height = Math.max(0, nextLayout.height - 2 * adjustment);
  }

  return nextLayout;
};

const getNestedRenderedContentLayouts = (node, renderedLayout, layoutState, space = 'canvas') => {
  const bodyBounds = getPosterBlockBodyBounds(node, renderedLayout);
  const numCols = node.properties?.contentNumCols || 1;
  const numRows = node.properties?.contentNumRows || 1;
  const gap = node.properties?.contentMargin ?? 0;
  const effectiveLayoutState = layoutState || node.properties?.contentLayoutState || {};

  const colWidth = calculateColWidth(bodyBounds.width, numCols, gap);
  const rowHeight = calculateRowHeight(bodyBounds.height, numRows, gap);

  const layouts = {};
  Object.entries(effectiveLayoutState).forEach(([childId, pos]) => {
    layouts[childId] = {
      x: (space === 'canvas' ? renderedLayout.x + bodyBounds.x : bodyBounds.x) + pos.col * (colWidth + gap),
      y: (space === 'canvas' ? renderedLayout.y + bodyBounds.y : bodyBounds.y) + pos.row * (rowHeight + gap),
      width: pos.colSpan * colWidth + (pos.colSpan - 1) * gap,
      height: pos.rowSpan * rowHeight + (pos.rowSpan - 1) * gap,
    };
  });
  return layouts;
};

const RenderPosterLayoutBlock = React.memo(({
  node,
  activeSlide,
  canvasSections,
  getPosterContentBounds,
  getPosterBlockHeaderHeight,
  getNestedRenderedContentLayouts,
  updateSelection,
  selectedIds,
  zoom,
  brand,
  editingNodeId,
  setFloatingMenu,
  setEditingNodeId,
  setEditingNodeLayout,
  setEditingNodeProps,
  handleUpdateNodeProperties,
  onAttachCaption,
  setIsDragging,
  stageRef,
  imageCaptionResizeRef,
  previewLayoutState,
  resizeDragRef,
  offsetX,
  offsetY,
  isPreviewing
}) => {
  const renderedLayout = canvasSections[node.id];
  let layout = renderedLayout ? { ...renderedLayout } : {
    ...getPosterContentBounds(),
    col: 0,
    row: 0,
    colSpan: activeSlide?.numCols || 1,
    rowSpan: activeSlide?.numRows || 1,
  };

  layout.x += offsetX;
  layout.y += offsetY;
  layout = getRenderedPosterBlockBoundsForLayout(
    node,
    layout,
    activeSlide?.settings?.gap ?? GAP,
    activeSlide?.numCols || 1
  );

  const childNodes = (node.children || [])
    .map(childId => activeSlide.sceneGraph.nodes[childId])
    .filter(Boolean);
  
  const headerNode = node.subType === 'title' ? null : childNodes.find(childNode => childNode.subType === 'header');
  const contentLayoutState = node.properties?.contentLayoutState || {};
  const contentMargin = node.properties?.contentMargin ?? 0;
  const headerHeight = getPosterBlockHeaderHeight(node);
  const currentPreviewState = (resizeDragRef.current?.parentId === node.id) ? previewLayoutState : null;
  const renderedContent = getNestedRenderedContentLayouts(node, layout, currentPreviewState, 'local');

  const onBlockClick = (e) => {
    e.cancelBubble = true;
    const isMulti = e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey;
    updateSelection((s) => {
      if (!isMulti) s.set(node.id);
      else s.toggle(node.id);
    });
  };

  const onPlusClick = (e, menuType = 'content') => {
    e.cancelBubble = true;
    const stage = stageRef.current;
    if (!stage) return;
    const containerRect = stage.container().getBoundingClientRect();
    const pointerPos = stage.getPointerPosition();
    if (!pointerPos) return;
    setFloatingMenu({ 
      x: containerRect.left + pointerPos.x, 
      y: containerRect.top + pointerPos.y, 
      nodeId: node.id, 
      menuType 
    });
  };

  const Component = node.subType === 'title' ? TitleNode : SectionNode;

  return (
    <Component
      key={node.id}
      node={node}
      isEmpty={Object.keys(contentLayoutState).length === 0}
      onClick={onBlockClick}
      onPlusClick={onPlusClick}
      zoom={zoom}
      headerHeight={headerHeight}
      isSelected={selectedIds.includes(node.id)}
      {...layout}
    >
      {headerNode && (
        <TextNode
          key={headerNode.id}
          id={headerNode.id}
          subType="header"
          x={0}
          y={0}
          width={layout.width}
          height={headerHeight}
          text={headerNode.properties?.text || "HEADER"}
          fontSize={headerNode.properties?.fontSize}
          fontWeight={headerNode.properties?.fontWeight}
          fontFamily={headerNode.properties?.fontFamily}
          textColor={headerNode.properties?.textColor || node.properties?.headerTextColor || "#ffffff"}
          backgroundFill={node.properties?.headerColor || "transparent"}
          textAlign={headerNode.properties?.textAlign}
          verticalAlign={headerNode.properties?.verticalAlign}
          lineHeight={headerNode.properties?.lineHeight}
          fontStyle={headerNode.properties?.fontStyle}
          textDecoration={headerNode.properties?.textDecoration}
          onUpdateText={(text) => handleUpdateNodeProperties(headerNode.id, { text })}
          paddingLeft={headerNode.properties?.paddingLeft}
          paddingRight={headerNode.properties?.paddingRight}
          paddingTop={headerNode.properties?.paddingTop}
          paddingBottom={headerNode.properties?.paddingBottom}
          onStartEdit={() => {
            setEditingNodeId(headerNode.id);
            setEditingNodeLayout({ x: layout.x, y: layout.y, width: layout.width, height: headerHeight });
            setEditingNodeProps({
              fontSize: headerNode.properties?.fontSize || 48,
              fontFamily: headerNode.properties?.fontFamily || 'Roboto',
              fontWeight: headerNode.properties?.fontWeight || 'bold',
              fontStyle: headerNode.properties?.fontStyle,
              textDecoration: headerNode.properties?.textDecoration,
              textAlign: headerNode.properties?.textAlign || 'center',
              verticalAlign: headerNode.properties?.verticalAlign || 'middle',
              lineHeight: headerNode.properties?.lineHeight || 1,
              textColor: headerNode.properties?.textColor || node.properties?.headerTextColor || "#ffffff",
              backgroundFill: node.properties?.headerColor || "transparent",
              paddingLeft: headerNode.properties?.paddingLeft ?? 10,
              paddingRight: headerNode.properties?.paddingRight ?? 10,
              paddingTop: headerNode.properties?.paddingTop ?? 10,
              paddingBottom: headerNode.properties?.paddingBottom ?? 10,
            });
          }}
          isSelected={selectedIds.includes(headerNode.id)}
            isEditing={editingNodeId === headerNode.id}
          onClick={(e) => {
              e.cancelBubble = true;
              const isMulti = e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey;
              updateSelection((s) => {
                  if (!isMulti) s.set(headerNode.id);
                  else s.toggle(headerNode.id);
              });
          }}
          zoom={zoom}
        />
      )}

      {Object.entries(renderedContent).map(([childId, childLayout]) => {
        const childNode = activeSlide.sceneGraph.nodes[childId];
        if (!childNode) return null;

        if (childNode.subType === 'imageContainer') {
          const captionNode = childNode.children.map(id => activeSlide.sceneGraph.nodes[id]).find(n => n?.subType === 'caption');
          const captionSpacingTop = contentMargin / 2;
          const hasCaption = !!captionNode;
          const captionHeight = captionNode?.properties?.captionHeight ?? 42;
          const imageAreaHeight = hasCaption ? Math.max(1, childLayout.height - captionHeight - captionSpacingTop) : childLayout.height;

          return (
            <Group key={childNode.id} x={childLayout.x} y={childLayout.y}>
              <ImageNode
                id={childNode.id}
                fillColor={childNode.properties?.fillColor}
                url={childNode.properties?.url}
                imageScale={childNode.properties?.imageScale}
                imageOffsetX={childNode.properties?.imageOffsetX}
                imageOffsetY={childNode.properties?.imageOffsetY}
                objectFit={childNode.properties?.objectFit}
                width={childLayout.width}
                height={imageAreaHeight}
                isSelected={selectedIds.includes(childNode.id) && !isPreviewing}
                zoom={zoom}
                onUpdateProperties={(props) => handleUpdateNodeProperties(childNode.id, props)}
                onAttachCaption={() => onAttachCaption?.(childNode.id)}
                hasCaption={hasCaption}
                onClick={(e) => {
                  e.cancelBubble = true;
                  const isMulti = e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey;
                  updateSelection((s) => {
                      if (!isMulti) s.set(childNode.id);
                      else s.toggle(childNode.id);
                  });
                }}
              />
              {hasCaption && (
                <Group y={imageAreaHeight + captionSpacingTop}>
                    <TextNode
                      id={captionNode.id}
                      subType="caption"
                      width={childLayout.width}
                      height={captionHeight}
                      isSelected={selectedIds.includes(captionNode.id) && !isPreviewing}
                      text={captionNode.properties?.text}
                      fontSize={captionNode.properties?.fontSize}
                      fontWeight={captionNode.properties?.fontWeight}
                      fontFamily={captionNode.properties?.fontFamily}
                      textColor={captionNode.properties?.textColor}
                      backgroundFill={captionNode.properties?.backgroundFill}
                      textAlign={captionNode.properties?.textAlign}
                      verticalAlign={captionNode.properties?.verticalAlign}
                      lineHeight={captionNode.properties?.lineHeight}
                      fontStyle={captionNode.properties?.fontStyle}
                      textDecoration={captionNode.properties?.textDecoration}
                      onUpdateText={(text) => handleUpdateNodeProperties(captionNode.id, { text })}
                      paddingLeft={captionNode.properties?.paddingLeft}
                      paddingRight={captionNode.properties?.paddingRight}
                      paddingTop={captionNode.properties?.paddingTop}
                      paddingBottom={captionNode.properties?.paddingBottom}
                      onStartEdit={() => {
                        setEditingNodeId(captionNode.id);
                        setEditingNodeLayout({
                          x: layout.x + childLayout.x,
                          y: layout.y + childLayout.y + imageAreaHeight + captionSpacingTop,
                          width: childLayout.width,
                          height: captionHeight
                        });
                        setEditingNodeProps({
                          fontSize: captionNode.properties?.fontSize || 24,
                          fontFamily: captionNode.properties?.fontFamily || 'Roboto',
                          fontWeight: captionNode.properties?.fontWeight || 'bold',
                          fontStyle: captionNode.properties?.fontStyle,
                          textDecoration: captionNode.properties?.textDecoration,
                          textAlign: captionNode.properties?.textAlign || 'left',
                          verticalAlign: captionNode.properties?.verticalAlign || 'top',
                          lineHeight: captionNode.properties?.lineHeight || 1,
                          textColor: captionNode.properties?.textColor || brand.primary,
                          backgroundFill: captionNode.properties?.backgroundFill,
                          paddingLeft: captionNode.properties?.paddingLeft ?? 10,
                          paddingRight: captionNode.properties?.paddingRight ?? 10,
                          paddingTop: captionNode.properties?.paddingTop ?? 10,
                          paddingBottom: captionNode.properties?.paddingBottom ?? 10,
                        });
                      }}
                      isSelected={selectedIds.includes(captionNode.id)}
                        isEditing={editingNodeId === captionNode.id}
                      onClick={(e) => {
                          e.cancelBubble = true;
                          const isMulti = e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey;
                          updateSelection((s) => {
                              if (!isMulti) s.set(captionNode.id);
                              else s.toggle(captionNode.id);
                          });
                      }}
                      zoom={zoom}
                    />
                    {!isPreviewing && (
                      <ResizeHandle
                        key={`${captionNode.id}-caption-separator`}
                        handle={{
                          id: `${captionNode.id}-caption-separator`,
                          orientation: 'horizontal',
                          gridLine: 0,
                          sideA: [childNode.id],
                          sideB: [captionNode.id],
                          x: 0,
                          y: -captionSpacingTop / 2,
                          length: childLayout.width,
                        }}
                        onDragStart={(_, e) => {
                          e.cancelBubble = true;
                          const stage = stageRef.current;
                          stage?.setPointersPositions?.(e?.evt || e);
                          const pointer = stage?.getPointerPosition();
                          const worldPos = pointerToWorld(stage, pointer);
                          if (!stage || !pointer || !worldPos) return;
                          imageCaptionResizeRef.current = {
                            captionNodeId: captionNode.id,
                            startY: worldPos.y,
                            initialHeight: captionHeight,
                          };
                          setIsDragging(true);
                        }}
                        onDragMove={(_, e) => {
                          const stage = stageRef.current;
                          if (!stage || !imageCaptionResizeRef.current) return;
                          stage.setPointersPositions?.(e?.evt || e);
                          const pointer = stage.getPointerPosition();
                          const worldPos = pointerToWorld(stage, pointer);
                          if (!worldPos) return;
                          const deltaY = worldPos.y - imageCaptionResizeRef.current.startY;
                          handleUpdateNodeProperties(captionNode.id, {
                            captionHeight: Math.max(10, imageCaptionResizeRef.current.initialHeight - deltaY),
                          });
                        }}
                        onDragEnd={() => {
                          imageCaptionResizeRef.current = null;
                          setIsDragging(false);
                        }}
                        zoom={zoom}
                      />
                    )}
                </Group>
              )}
            </Group>
          );
        }

        if (childNode.subType === 'text') {
          return (
            <TextNode
              key={childNode.id}
              id={childNode.id}
              subType="text"
              x={childLayout.x}
              y={childLayout.y}
              width={childLayout.width}
              height={childLayout.height}
              text={childNode.properties?.text}
              fontSize={childNode.properties?.fontSize}
              fontWeight={childNode.properties?.fontWeight}
              fontFamily={childNode.properties?.fontFamily}
              textColor={childNode.properties?.textColor}
              backgroundFill={childNode.properties?.backgroundFill}
              textAlign={childNode.properties?.textAlign}
              verticalAlign={childNode.properties?.verticalAlign}
              lineHeight={childNode.properties?.lineHeight}
              fontStyle={childNode.properties?.fontStyle}
              textDecoration={childNode.properties?.textDecoration}
              onUpdateText={(text) => handleUpdateNodeProperties(childNode.id, { text })}
              paddingLeft={childNode.properties?.paddingLeft}
              paddingRight={childNode.properties?.paddingRight}
              paddingTop={childNode.properties?.paddingTop}
              paddingBottom={childNode.properties?.paddingBottom}
              onStartEdit={() => {
                setEditingNodeId(childNode.id);
                setEditingNodeLayout({
                  x: layout.x + childLayout.x,
                  y: layout.y + childLayout.y,
                  width: childLayout.width,
                  height: childLayout.height
                });
                setEditingNodeProps({
                  fontSize: childNode.properties?.fontSize || 30,
                  fontFamily: childNode.properties?.fontFamily || 'Roboto',
                  fontWeight: childNode.properties?.fontWeight || 'bold',
                  fontStyle: childNode.properties?.fontStyle,
                  textDecoration: childNode.properties?.textDecoration,
                  textAlign: childNode.properties?.textAlign || 'left',
                  verticalAlign: childNode.properties?.verticalAlign || 'top',
                  lineHeight: childNode.properties?.lineHeight || 1.15,
                  textColor: childNode.properties?.textColor || brand.primary,
                  backgroundFill: childNode.properties?.backgroundFill,
                  paddingLeft: childNode.properties?.paddingLeft ?? 10,
                  paddingRight: childNode.properties?.paddingRight ?? 10,
                  paddingTop: childNode.properties?.paddingTop ?? 10,
                  paddingBottom: childNode.properties?.paddingBottom ?? 10,
                });
              }}
              isSelected={selectedIds.includes(childNode.id)}
                isEditing={editingNodeId === childNode.id}
              onClick={(e) => {
                  e.cancelBubble = true;
                  const isMulti = e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey;
                  updateSelection((s) => {
                      if (!isMulti) s.set(childNode.id);
                      else s.toggle(childNode.id);
                  });
              }}
              zoom={zoom}
            />
          );
        }
        if (childNode.subType === 'empty') {
          const invScale = 1 / (zoom / 100);
          return (
            <Group key={childId} x={childLayout.x} y={childLayout.y}>
              <Rect
                width={childLayout.width}
                height={childLayout.height}
                fill="transparent"
                stroke={brand.primary}
                strokeWidth={1}
                dash={[10, 10]}
                opacity={0.2}
              />
              <Circle
                x={childLayout.width / 2}
                y={childLayout.height / 2}
                radius={16 * invScale}
                fill={brand.surfaceLight}
                onClick={(e) => onPlusClick(e)}
                onMouseEnter={(e) => {
                  const stage = e.target.getStage();
                  if (stage) stage.container().style.cursor = 'pointer';
                }}
                onMouseLeave={(e) => {
                  const stage = e.target.getStage();
                  if (stage) stage.container().style.cursor = 'default';
                }}
              />
              <Text
                text="+"
                x={childLayout.width / 2 - 16 * invScale}
                y={childLayout.height / 2 - 16 * invScale}
                width={32 * invScale}
                height={32 * invScale}
                align="center"
                verticalAlign="middle"
                fontSize={24 * invScale}
                fill={brand.primary}
                listening={false}
              />
            </Group>
          );
        }
        return null;
      })}
    </Component>
  );
});

const RenderEmptyCanvas = React.memo(({
  width,
  height,
  invScale,
  brand,
  setFloatingMenu,
  stageRef,
  offsetX,
  offsetY
}) => (
  <Group
    x={offsetX}
    y={offsetY}
    listening={true}
    onMouseEnter={(e) => {
      const stage = e.target.getStage();
      if (stage) stage.container().style.cursor = 'pointer';
    }}
    onMouseLeave={(e) => {
      const stage = e.target.getStage();
      if (stage) stage.container().style.cursor = 'default';
    }}
    onClick={(e) => {
      e.cancelBubble = true;
      const stage = stageRef.current;
      if (!stage) return;
      const containerRect = stage.container().getBoundingClientRect();
      const pointerPos = stage.getPointerPosition();
      if (!pointerPos) return;
      setFloatingMenu({ 
        x: containerRect.left + pointerPos.x, 
        y: containerRect.top + pointerPos.y, 
        nodeId: 'root', 
        menuType: 'layout' 
      });
    }}
  >
    <Circle x={width / 2} y={height / 2 - (11 * invScale)} radius={14 * invScale} fill={brand.surfaceLight} />
    <Text
      text="+"
      x={width / 2 - (14 * invScale)}
      y={height / 2 - (14 * invScale) - (11 * invScale)}
      width={28 * invScale}
      height={28 * invScale}
      align="center"
      verticalAlign="middle"
      fontSize={18 * invScale}
      fill={brand.primary}
      listening={false}
    />
    <Text
      text="Add or drop Layout component"
      x={0}
      y={height / 2 + (22 * invScale)}
      width={width}
      align="center"
      fontSize={12 * invScale}
      fill={brand.primary}
      listening={false}
    />
  </Group>
));

// --- Custom Hooks ---

const useCanvasView = ({ 
  viewport, 
  zoom, 
  setZoom, 
  containerRef, 
  scaleRef, 
  pivotWorldRef, 
  viewportOffsetRef, 
  canvaDimensionsRef, 
  setStagePosition, 
  stageRef 
}) => {
  const viewportRef = useRef(viewport);

  const clampStagePosition = useCallback((pos) => {
    const scale = scaleRef.current || 1;
    const scaledOffsetX = viewportOffsetRef.current.offsetX * scale;
    const scaledOffsetY = viewportOffsetRef.current.offsetY * scale;
    const scaledCanvasWidth = canvaDimensionsRef?.current.width * scale;
    const scaledCanvasHeight = canvaDimensionsRef?.current.height * scale;

    const minXOffsetbound = viewportRef.current.w - scaledOffsetX - scaledCanvasWidth;
    const maxXOffsetbound = scaledOffsetX;
    const minYOffsetbound = viewportRef.current.h - scaledOffsetY - scaledCanvasHeight;
    const maxYOffsetbound = scaledOffsetY;

    return {
      x: Math.max(minXOffsetbound, Math.min(maxXOffsetbound, pos.x)),
      y: Math.max(minYOffsetbound, Math.min(maxYOffsetbound, pos.y)),
    };
  }, [viewportOffsetRef, canvaDimensionsRef, scaleRef]);

  useEffect(() => {
    if (!viewport.w || !viewport.h) return;
    const scale = scaleRef.current;
    viewportRef.current = viewport;
    setStagePosition({
      x: viewport.w / 2 - (canvaDimensionsRef?.current.width / 2) * scale,
      y: viewport.h / 2 - (canvaDimensionsRef?.current.height / 2) * scale,
    });
  }, [viewport.w, viewport.h, canvaDimensionsRef, scaleRef, setStagePosition]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const newScale = zoom / 100;
    scaleRef.current = newScale;

    setStagePosition((prev) => {
      const pivot = pivotWorldRef.current;
      if (!pivot) {
        return {
          x: viewport.w / 2 - (canvaDimensionsRef?.current.width / 2) * newScale,
          y: viewport.h / 2 - (canvaDimensionsRef?.current.height / 2) * newScale,
        };
      }

      return clampStagePosition({
        x: pivot.screenX - pivot.worldX * newScale,
        y: pivot.screenY - pivot.worldY * newScale,
      });
    });
  }, [zoom, clampStagePosition, viewport.w, viewport.h, canvaDimensionsRef, stageRef, pivotWorldRef, scaleRef, setStagePosition]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleWheel = (e) => {
      e.preventDefault();
      const stage = stageRef.current;
      if (!stage) return;

      const pointer = stage.getPointerPosition();
      if (!pointer) return;

      const scale = scaleRef.current;
      pivotWorldRef.current = {
        worldX: (pointer.x - stage.x()) / scale,
        worldY: (pointer.y - stage.y()) / scale,
        screenX: pointer.x,
        screenY: pointer.y,
      };

      if (e.ctrlKey || e.metaKey) {
        setZoom((z) => Math.min(1000, Math.max(10, z * (e.deltaY > 0 ? 0.92 : 1.08))));
      } else {
        setStagePosition((p) => clampStagePosition({
          x: p.x - e.deltaX,
          y: p.y - e.deltaY,
        }));
      }
    };

    container.addEventListener("wheel", handleWheel, { passive: false });
    return () => container.removeEventListener("wheel", handleWheel);
  }, [containerRef, stageRef, scaleRef, pivotWorldRef, setZoom, setStagePosition, clampStagePosition]);

  return { clampStagePosition };
};

const useCanvasSelection = ({
  activeSlide,
  stageRef,
  selectionRectRef,
  selectionAreaRef,
  isDrawingBrush,
  isCanvasSizeEditing,
  mode,
  updateSelection,
  setShowTransformPanel,
  setContextMenu,
  setIsSelecting,
  setDrawingPoints,
  drawingPoints,
  setPreviewPoint,
  groupIdVsParentMap,
  finalizeBrushDrawing
}) => {
  const handleMouseDown = useCallback((e) => {
    setContextMenu(null);
    const stage = stageRef.current;
    if (!stage) return;
    const clickedOnEmpty = e.target === stage || e.target.name() === 'canvas-background';
    if (!clickedOnEmpty && e.target !== stage) return; 

    if (!(e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey)) {
      updateSelection(s => s.clear());
      setShowTransformPanel(false);
    }

    const pointer = stage.getPointerPosition();
    const world = pointerToWorld(stage, pointer);
    if (!world) return;

    if (isDrawingBrush) {
      setDrawingPoints([...drawingPoints, world.x, world.y]);
      return;
    }

    if (isCanvasSizeEditing) return;
    if (mode === 'poster') return;

    selectionAreaRef.current = { x1: world.x, y1: world.y, x2: world.x, y2: world.y };
    setIsSelecting(true);

    const rect = selectionRectRef.current;
    if (rect) {
      rect.visible(false);
      rect.setAttrs({ x: world.x, y: world.y, width: 0, height: 0 });
      rect.getLayer()?.batchDraw();
    }
  }, [stageRef, isDrawingBrush, drawingPoints, isCanvasSizeEditing, mode, updateSelection, setShowTransformPanel, setContextMenu, setIsSelecting, setDrawingPoints, selectionAreaRef, selectionRectRef]);

  const handleMouseMove = useCallback((e) => {
    const stage = stageRef.current;
    if (!stage) return;
    const pointer = stage.getPointerPosition();
    const world = pointerToWorld(stage, pointer);
    if (!world) return;
    if (isDrawingBrush) setPreviewPoint({ x: world.x, y: world.y });
  }, [stageRef, isDrawingBrush, setPreviewPoint]);

  const handleMouseUp = useCallback((e, isSelectingLocal) => {
    if (isDrawingBrush) return;
    if (!isSelectingLocal) return;

    const rect = selectionRectRef.current;
    if (!rect || !rect.visible()) return;

    const selectionBox = rect.getClientRect();
    const stage = stageRef.current;

    const selected = stage.find(".selectable").filter((node) => {
      const box = node.getClientRect();
      return Konva.Util.haveIntersection(selectionBox, box);
    });

    const intersectedNodeIds = selected.map((node) => node.id());
    const rootGroupsToSelect = new Set();
    const individualNodesToSelect = new Set();
    
    intersectedNodeIds.forEach((nodeId) => {
      const rootId = getRootGroup(nodeId, groupIdVsParentMap);
      if (rootId !== nodeId) rootGroupsToSelect.add(rootId);
      else {
        const topLevel = getTopLevelGroup(activeSlide.sceneGraph, nodeId);
        if (topLevel) rootGroupsToSelect.add(topLevel);
        else individualNodesToSelect.add(nodeId);
      }
    });
    
    updateSelection(s => s.set([...Array.from(rootGroupsToSelect), ...Array.from(individualNodesToSelect)]));

    rect.visible(false);
    rect.setAttrs({ x: 0, y: 0, width: 0, height: 0 });
    rect.getLayer()?.batchDraw();
  }, [isDrawingBrush, selectionRectRef, stageRef, groupIdVsParentMap, activeSlide?.sceneGraph, updateSelection]);

  return { handleMouseDown, handleMouseMove, handleMouseUp };
};

const useCanvasInteraction = ({
  activeSlide,
  selection,
  updateSelection,
  stageRef,
  latestSceneGraphRef,
  pushSceneGraphUpdate,
  setIsDragging,
  dragHistoryStartRef,
  dragChangedRef,
  snapContextRef,
  activeSnapTargets,
  setActiveSnapTargets,
  draggingTransformerRef,
  transformActiveRef,
  transformHistoryStartRef,
  transformChangedRef,
  enableSnapping,
  snapToGrid,
  showGrid,
  snapToRuler,
  showRuler,
  snapToGuidelines,
  showGuidelines,
  gridSize,
  guides,
  shapes,
  canvaDimensionsRef,
  offsetX,
  offsetY
}) => {
  const getSelectedDragEntityIds = useCallback(() => {
    const selectedGroupIds = selection.getGroupIds();
    const groupedLeafIds = new Set(
      selectedGroupIds.flatMap((groupId) => getGroupNodes(activeSlide.sceneGraph, groupId))
    );
    const individualNodeIds = selection
      .getNodeIds()
      .filter((nodeId) => !groupedLeafIds.has(nodeId));

    const entityIds = [...selectedGroupIds, ...individualNodeIds];
    console.debug('[CanvasArea] getSelectedDragEntityIds', {
      selectedGroupIds,
      groupedLeafIds: Array.from(groupedLeafIds),
      individualNodeIds,
      entityIds,
    });
    return entityIds;
  }, [selection, activeSlide.sceneGraph]);

  const handleDragStart = useCallback((e, id, type="node") => {
    if(!selection.hasNode(id)) updateSelection(s => s.set(id));
    setIsDragging(true);
    dragHistoryStartRef.current = activeSlide?.sceneGraph ? JSON.parse(JSON.stringify(activeSlide.sceneGraph)) : null;
    dragChangedRef.current = false;
    
    const node = e.target;
    if (node) {
      const selectedEntityIds = type === "group" ? [id] : getSelectedDragEntityIds();
      console.debug('[CanvasArea] handleDragStart', {
        id,
        type,
        selectedEntityIds,
        selectionNodeIds: selection.getNodeIds(),
        selectionGroupIds: selection.getGroupIds(),
        nodePosition: { x: node.x(), y: node.y() },
      });
      snapContextRef.current = createSnapContext(selectedEntityIds, { x: node.x(), y: node.y() });
    }
    
    if (draggingTransformerRef.current && stageRef.current) {
      const selectedNodes = (type === "group" ? [id] : getSelectedDragEntityIds())
        .map((nid) => stageRef.current.findOne(`#${nid}`))
        .filter(Boolean);
      if (selectedNodes.length > 0) {
        draggingTransformerRef.current.nodes(selectedNodes);
        draggingTransformerRef.current.getLayer().batchDraw();
      }
    }
  }, [selection, updateSelection, setIsDragging, dragHistoryStartRef, activeSlide?.sceneGraph, snapContextRef, draggingTransformerRef, stageRef, getSelectedDragEntityIds]);

  const handleDragMove = useCallback((e, id, type="node") => {
    const node = e.target;
    const dragEntityIds = type === "group" ? [id] : getSelectedDragEntityIds();
    console.debug('[CanvasArea] handleDragMove:start', {
      id,
      type,
      dragEntityIds,
      selectionNodeIds: selection.getNodeIds(),
      selectionGroupIds: selection.getGroupIds(),
      nodePosition: { x: node.x(), y: node.y() },
    });
    if (enableSnapping && node && snapContextRef.current) {
      const selectedNodes = dragEntityIds
        .map((nid) => stageRef.current.findOne(`#${nid}`))
        .filter(Boolean);
      
      if (selectedNodes.length > 0) {
        const stage = stageRef.current;
        const scale = stage.scaleX();
        const position = stage.position();
        const viewWidth = stage.width() / scale;
        const viewHeight = stage.height() / scale;
        const startX = -position.x / scale - viewWidth / 2;
        const startY = -position.y / scale - viewHeight / 2;
        
        const runtimeConfig = {
          ...SNAP_CONFIG,
          enableGridSnap: enableSnapping && snapToGrid && showGrid,
          enableRulerSnap: enableSnapping && snapToRuler && showRuler,
          enableAlignmentSnap: enableSnapping && snapToGuidelines && showGuidelines,
          thresholdWorldPx: SNAP_CONFIG.THRESHOLD_SCREEN_PX / scale,
          gridConfig: (enableSnapping && snapToGrid && showGrid) ? { gridSize, canvasOffsetX: offsetX, canvasOffsetY: offsetY, viewport: { startX, startY, endX: startX + viewWidth * 2, endY: startY + viewHeight * 2 } } : null,
          rulerConfig: (enableSnapping && snapToRuler && showRuler) ? { guides } : null,
          alignmentPositions: (enableSnapping && snapToGuidelines && showGuidelines) ? (() => {
            const { canvasPositions, shapePositions } = collectAlignmentPositions(stage, dragEntityIds, shapes, canvaDimensionsRef?.current.width, canvaDimensionsRef?.current.height, offsetX, offsetY);
            return [...canvasPositions, ...shapePositions];
          })() : null,
        };
        
        const snapResult = computeSnapOffset(selectedNodes, { x: node.x(), y: node.y() }, activeSlide.sceneGraph, snapContextRef.current, runtimeConfig, stage);
        console.debug('[CanvasArea] handleDragMove:snap', {
          id,
          type,
          dragEntityIds,
          selectedNodeIds: selectedNodes.map((selectedNode) => selectedNode.id()),
          snapResult,
        });
        
        if (snapResult.x !== 0 || snapResult.y !== 0) {
          selectedNodes.forEach((n) => { n.x(n.x() + snapResult.x); n.y(n.y() + snapResult.y); });
        }
        
        if (snapResult.snappedTargetX?.id !== activeSnapTargets.x?.id || snapResult.snappedTargetY?.id !== activeSnapTargets.y?.id) {
          setActiveSnapTargets({ x: snapResult.snappedTargetX, y: snapResult.snappedTargetY });
        }
      }
    }
    
    if (draggingTransformerRef.current) draggingTransformerRef.current.getLayer().batchDraw();

    let sceneGraph = latestSceneGraphRef.current || activeSlide.sceneGraph;
    const nodeIdsToUpdate = type === "group" ? [id] : selection.getNodeIds();
    console.debug('[CanvasArea] handleDragMove:update-scene-graph', {
      id,
      type,
      nodeIdsToUpdate,
    });
    nodeIdsToUpdate.forEach(nid => {
      const konvaNode = stageRef.current.findOne(`#${nid}`);
      if (!konvaNode) return;
      sceneGraph = type === "group" ? updateGroupTransform(sceneGraph, nid, { x: konvaNode.x(), y: konvaNode.y() }) : updateNodeTransform(sceneGraph, nid, { x: konvaNode.x(), y: konvaNode.y() });
    });
    dragChangedRef.current = true;
    pushSceneGraphUpdate(sceneGraph, { trackHistory: false });
  }, [enableSnapping, snapContextRef, selection, stageRef, gridSize, offsetX, offsetY, guides, shapes, canvaDimensionsRef, activeSlide?.sceneGraph, activeSnapTargets, setActiveSnapTargets, draggingTransformerRef, latestSceneGraphRef, pushSceneGraphUpdate, getSelectedDragEntityIds, snapToGrid, showGrid, snapToRuler, showRuler, snapToGuidelines, showGuidelines]);

  const handleDragEnd = useCallback(() => {
    setIsDragging(false);
    snapContextRef.current = null;
    setActiveSnapTargets({ x: null, y: null });
    if (draggingTransformerRef.current) draggingTransformerRef.current.nodes([]);

    if (dragChangedRef.current && dragHistoryStartRef.current && latestSceneGraphRef.current) {
      pushSceneGraphUpdate(latestSceneGraphRef.current, { trackHistory: true, historyBeforeSceneGraph: dragHistoryStartRef.current, historyLabel: "move" });
    }
    dragHistoryStartRef.current = null;
    dragChangedRef.current = false;
  }, [setIsDragging, setActiveSnapTargets, draggingTransformerRef, dragChangedRef, dragHistoryStartRef, latestSceneGraphRef, pushSceneGraphUpdate]);

  const handleTransformStart = useCallback(() => {
    if (transformActiveRef.current) return;
    transformActiveRef.current = true;
    transformHistoryStartRef.current = activeSlide?.sceneGraph ? JSON.parse(JSON.stringify(activeSlide.sceneGraph)) : null;
    transformChangedRef.current = false;
  }, [activeSlide?.sceneGraph]);

  const handleTransformEnd = useCallback(() => {
    if (!transformActiveRef.current) return;
    transformActiveRef.current = false;
    if (transformChangedRef.current && transformHistoryStartRef.current && latestSceneGraphRef.current) {
      pushSceneGraphUpdate(latestSceneGraphRef.current, { trackHistory: true, historyBeforeSceneGraph: transformHistoryStartRef.current, historyLabel: "transform" });
    }
    transformHistoryStartRef.current = null;
    transformChangedRef.current = false;
  }, [latestSceneGraphRef, pushSceneGraphUpdate]);

  const handleTransform = useCallback((e, id, type="node") => {
    let sceneGraph = latestSceneGraphRef.current || activeSlide.sceneGraph;
    const nodeIdsToUpdate = type === "group" ? [id] : selection.getNodeIds();
    nodeIdsToUpdate.forEach(nid => {
      const kn = stageRef.current.findOne(`#${nid}`);
      if (!kn) return;
      const trans = { x: kn.x(), y: kn.y(), rotation: kn.rotation(), scaleX: kn.scaleX(), scaleY: kn.scaleY() };
      sceneGraph = type === "group" ? updateGroupTransform(sceneGraph, nid, trans) : updateNodeTransform(sceneGraph, nid, trans);
    });
    transformChangedRef.current = true;
    pushSceneGraphUpdate(sceneGraph, { trackHistory: false });
  }, [latestSceneGraphRef, activeSlide?.sceneGraph, selection, stageRef, pushSceneGraphUpdate]);

  return { handleDragStart, handleDragMove, handleDragEnd, handleTransform, handleTransformStart, handleTransformEnd };
};

const CanvasArea = ({
  selectedBrush,
  onBrushComplete,
  mode = 'illustration',
  activeSlide,
  setSceneGraph,
  viewport,
  viewportOffsetRef,
  zoom,
  canvaColour,
  setDimensions,
  setZoom,
  containerRef,
  scaleRef,
  pivotWorldRef,
  showGrid,
  showRuler,
  setShowRuler,
  showGuidelines,
  gridSize,
  enableSnapping,
  snapToGrid,
  snapToRuler,
  snapToGuidelines,
  setCanvasSize,
  canvasSize,
  isCanvasSizeEditing,
  setStagePosition,
  stagePosition,
  setCanvaSettingInputState,
  setFigurePositionsOnAllSlides,
  onRegisterCapture,
  onAddSection,
  onInsertSection,
  onResizeLayout,
  onInsertContent,
  onResizeContentLayout,
  onAttachCaption,
  onSelectionChange,
  isPreviewing,
  isAdjusting
}) => {
  const stageRef = useRef();
  const canvaRef = useRef();
  const transformerRef = useRef();
  const hoverTransformerRef = useRef();
  const draggingTransformerRef = useRef();
  const canvaTransformerRef = useRef();
  const canvaTransformerLRef = useRef();
  const selectionRectRef = useRef();
  const selectionAreaRef = useRef({ x1: 0, y1: 0, x2: 0, y2: 0 });
  const viewportRef = useRef(viewport);
  const canvaDimensionsRef = useRef({ 
    width: canvasSize.widthPx || activeSlide?.width || 960, 
    height: canvasSize.heightPx || activeSlide?.height || 672 
  });
  console.log('[CanvasArea] props received:', { 
    'canvasSize': canvasSize, 
    'activeSlide?.width': activeSlide?.width, 
    'activeSlide?.height': activeSlide?.height,
    'canvaDimensionsRef': canvaDimensionsRef.current
  });
  
  const [selectedIds, setSelectedIds] = useState([]);
  const [isSelecting, setIsSelecting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [contextMenu, setContextMenu] = useState(null);
  const [showTransformPanel, setShowTransformPanel] = useState(false);
  const [hoveredId, setHoveredId] = useState(null);
  const [hoveredGroupId, setHoveredGroupId] = useState(null);
  const [activeSnapTargets, setActiveSnapTargets] = useState({ x: null, y: null });
  const [guides, setGuides] = useState([]);
  const [selectionTick, setSelectionTick] = useState(0);
  const [transformPanelTick, setTransformPanelTick] = useState(0);
  const [resizeTooltip, setResizeTooltip] = useState(null);
  const [isDrawingBrush, setIsDrawingBrush] = useState(false);
  const [drawingPoints, setDrawingPoints] = useState([]);
  const [previewPoint, setPreviewPoint] = useState(null);
  const [posterInsertionPreview, setPosterInsertionPreview] = useState(null);
  const [floatingMenu, setFloatingMenu] = useState(null);
  const [editingNodeId, setEditingNodeId] = useState(null);
  const [editingNodeLayout, setEditingNodeLayout] = useState(null);
  const [editingNodeProps, setEditingNodeProps] = useState(null);
  const [previewLayoutState, setPreviewLayoutState] = useState(null);

  const latestSceneGraphRef = useRef(activeSlide?.sceneGraph);
  const dragHistoryStartRef = useRef(null);
  const dragChangedRef = useRef(false);
  const snapContextRef = useRef(null);
  const transformActiveRef = useRef(false);
  const transformHistoryStartRef = useRef(null);
  const transformChangedRef = useRef(false);
  const activeTransformerRef = useRef(null);
  const frozenTransformPosRef = useRef({ x: 0, y: 0 });
  const pendingTransformPanelRef = useRef(false);
  const resizeDragRef = useRef(null);
  const imageCaptionResizeRef = useRef(null);
  const previewLayoutStateRef = useRef(previewLayoutState);
  const committedRootLayoutRef = useRef(null);
  const lastModifierRef = useRef({ ctrl: false });
  const groupCycleIndexRef = useRef(0);
  const currentDragComponentTypeRef = useRef(null);
  const lastDragHoverPosRef = useRef(null);
  const triggerPreviewUpdateRef = useRef(null);
  const committedRootLayoutState = committedRootLayoutRef.current;

  useEffect(() => {
    previewLayoutStateRef.current = previewLayoutState;
  }, [previewLayoutState]);

  useEffect(() => {
    committedRootLayoutRef.current = null;
  }, [activeSlide?.id]);

  useEffect(() => {
    const committedLayout = committedRootLayoutRef.current;
    if (!committedLayout) return;
    const hasCaughtUp = areLayoutStatesEqual(activeSlide?.layoutState, committedLayout);
    console.debug('[CanvasArea] poster-root-layout-sync-check', {
      activeSlideId: activeSlide?.id,
      hasCaughtUp,
      activeLayout: summarizeLayoutState(activeSlide?.layoutState),
      committedLayout: summarizeLayoutState(committedLayout),
    });
    if (hasCaughtUp) {
      console.debug('[CanvasArea] poster-root-layout-sync-complete', {
        activeSlideId: activeSlide?.id,
      });
      committedRootLayoutRef.current = null;
    }
  }, [activeSlide?.id, activeSlide?.layoutState]);
  
  const groupIdVsParentMap = useMemo(() => {
    const map = {};
    if (!activeSlide?.sceneGraph) return map;
    
    const collect = (nodeId, parentId) => {
      const node = activeSlide.sceneGraph.nodes[nodeId];
      if (!node) return;
      map[nodeId] = parentId;
      if (node.type === 'group') {
        (node.children || []).forEach(cid => collect(cid, nodeId));
      }
    };
    
    const root = activeSlide.sceneGraph.nodes[activeSlide.sceneGraph.root];
    if (root) {
      (root.children || []).forEach(cid => collect(cid, null));
    }
    return map;
  }, [activeSlide?.sceneGraph]);

  const selection = useMemo(() => new Selection(activeSlide?.sceneGraph), [activeSlide?.sceneGraph]);

  const selectedGroupId = useMemo(() => {
    if (mode === 'poster') return null;
    if (!selectedIds.length || !activeSlide?.sceneGraph) return null;
    const groupIds = new Set(
      selectedIds.map(id => getTopLevelGroup(activeSlide.sceneGraph, id)).filter(Boolean)
    );
    return groupIds.size === 1 ? Array.from(groupIds)[0] : null;
  }, [mode, selectedIds, activeSlide?.sceneGraph]);

  const selectedTopLevelIds = useMemo(() => {
    if (mode === 'poster') return selectedIds;
    if (!selectedIds.length || !activeSlide?.sceneGraph) return [];

    return Array.from(new Set(
      selectedIds.map((id) => getTopLevelGroup(activeSlide.sceneGraph, id) || id)
    ));
  }, [mode, selectedIds, activeSlide?.sceneGraph]);
  
  const updateSelection = useCallback((callback) => {
    if (mode === 'poster') {
      const currentIds = [...selectedIds];
      const currentSet = new Set(currentIds);
      const posterSelectionApi = {
        set(value) {
          currentSet.clear();
          if (Array.isArray(value)) {
            value.filter(Boolean).forEach((id) => currentSet.add(id));
          } else if (value) {
            currentSet.add(value);
          }
          return this;
        },
        toggle(value) {
          if (!value) return this;
          if (currentSet.has(value)) currentSet.delete(value);
          else currentSet.add(value);
          return this;
        },
        clear() {
          currentSet.clear();
          return this;
        },
        add(value) {
          if (value) currentSet.add(value);
          return this;
        },
        remove(value) {
          if (value) currentSet.delete(value);
          return this;
        },
        getNodeIds() {
          return Array.from(currentSet);
        },
        getGroupIds() {
          return [];
        }
      };

      callback(posterSelectionApi);
      const nextIds = posterSelectionApi.getNodeIds();
      console.debug('[CanvasArea] updateSelection-poster', {
        previousSelectedIds: selectedIds,
        nextSelectedIds: nextIds,
      });
      setSelectedIds(nextIds);
      onSelectionChange?.(nextIds);
      setSelectionTick((tick) => tick + 1);
      return;
    }

    selection.set(selectedIds);
    callback(selection);
    const nextIds = selection.getNodeIds();
    console.debug('[CanvasArea] updateSelection', {
      previousSelectedIds: selectedIds,
      nextSelectedIds: nextIds,
      nextSelectedGroupIds: selection.getGroupIds(),
      selectedTopLevelIds,
    });
    setSelectedIds(nextIds);
    onSelectionChange?.(nextIds);
    setSelectionTick((tick) => tick + 1);
  }, [selectedIds, selection, onSelectionChange, selectedTopLevelIds]);

  const pushSceneGraphUpdate = useCallback((newSg, options = {}) => {
    latestSceneGraphRef.current = newSg;
    setSceneGraph(activeSlide?.id, newSg, options);
  }, [setSceneGraph, activeSlide?.id]);

  const { clampStagePosition } = useCanvasView({
    viewport, zoom, setZoom, containerRef, scaleRef, pivotWorldRef, viewportOffsetRef, canvaDimensionsRef, setStagePosition, stageRef
  });

  const { handleMouseDown, handleMouseMove, handleMouseUp } = useCanvasSelection({
    activeSlide, stageRef, selectionRectRef, selectionAreaRef, isDrawingBrush, isCanvasSizeEditing, mode, updateSelection, setShowTransformPanel, setContextMenu, setIsSelecting, setDrawingPoints, drawingPoints, setPreviewPoint, groupIdVsParentMap, finalizeBrushDrawing: null
  });

  const interactionHandlers = useCanvasInteraction({
    activeSlide,
    selection,
    updateSelection,
    stageRef,
    latestSceneGraphRef,
    pushSceneGraphUpdate,
    setIsDragging,
    dragHistoryStartRef,
    dragChangedRef,
    snapContextRef,
    activeSnapTargets,
    setActiveSnapTargets,
    draggingTransformerRef,
    transformActiveRef,
    transformHistoryStartRef,
    transformChangedRef,
    enableSnapping,
    snapToGrid,
    showGrid,
    snapToRuler,
    showRuler,
    snapToGuidelines,
    showGuidelines,
    gridSize,
    guides,
    shapes: useMemo(() => activeSlide?.sceneGraph ? Object.values(activeSlide.sceneGraph.nodes).filter((n) => n.type !== 'group' && n.type !== 'root') : [], [activeSlide?.sceneGraph]),
    canvaDimensionsRef,
    offsetX: 0,
    offsetY: 0
  });

  useEffect(() => {
    latestSceneGraphRef.current = activeSlide?.sceneGraph || null;
    dragHistoryStartRef.current = null;
    dragChangedRef.current = false;
    snapContextRef.current = null;
    transformHistoryStartRef.current = null;
    transformChangedRef.current = false;
    transformActiveRef.current = false;
    setIsDragging(false);
    setActiveSnapTargets({ x: null, y: null });
    setSelectedIds([]);
    hoverTransformerRef.current?.nodes([]);
    hoverTransformerRef.current?.getLayer()?.batchDraw();
    draggingTransformerRef.current?.nodes([]);
    draggingTransformerRef.current?.getLayer()?.batchDraw();
    transformerRef.current?.nodes([]);
    transformerRef.current?.getLayer()?.batchDraw();
    console.debug('[CanvasArea] slide-change-reset', {
      activeSlideId: activeSlide?.id,
      sceneGraphRoot: activeSlide?.sceneGraph?.root,
    });
  }, [activeSlide?.id, activeSlide?.sceneGraph]);

  useEffect(() => {
    console.debug('[CanvasArea] selection-state', {
      selectedIds,
      selectedTopLevelIds,
      selectedGroupId,
    });
  }, [selectedIds, selectedTopLevelIds, selectedGroupId]);

  // Sync transformer nodes with selectedIds
  useEffect(() => {
    if (!stageRef.current || !transformerRef.current) return;
    const stage = stageRef.current;
    const selectedNodes = selectedTopLevelIds.map(id => stage.findOne(`#${id}`)).filter(Boolean);
    transformerRef.current.nodes(selectedNodes);
    transformerRef.current.getLayer()?.batchDraw();
  }, [selectedTopLevelIds, isDragging]);

  // Sync canvaDimensionsRef with canvasSize changes (ref-only — CanvasSettings owns setDimensions calls)
  useEffect(() => {
    if (!canvasSize.widthPx || !canvasSize.heightPx) return;
    canvaDimensionsRef.current = { width: canvasSize.widthPx, height: canvasSize.heightPx };
  }, [canvasSize.widthPx, canvasSize.heightPx]);

  // Register capture callback for thumbnails (use a stable ref-based approach)
  const captureRef = useRef(null);
  useEffect(() => {
    captureRef.current = () => stageRef.current?.toDataURL({ pixelRatio: 0.25 });
  });
  useEffect(() => {
    if (!onRegisterCapture) return;
    onRegisterCapture(() => captureRef.current?.());
  }, [onRegisterCapture]);

  // Keyboard shortcuts — use refs to avoid stale closures
  const selectedIdsRef = useRef(selectedIds);
  useEffect(() => { selectedIdsRef.current = selectedIds; }, [selectedIds]);
  const activeSlideRef = useRef(activeSlide);
  useEffect(() => { activeSlideRef.current = activeSlide; }, [activeSlide]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      const ids = selectedIdsRef.current;
      const slide = activeSlideRef.current;
      if (!slide?.sceneGraph) return;

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        if (ids.length === 0 || mode === 'poster') return;
        e.preventDefault();
        const nudge = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -nudge : e.key === 'ArrowRight' ? nudge : 0;
        const dy = e.key === 'ArrowUp' ? -nudge : e.key === 'ArrowDown' ? nudge : 0;

        let nextSg = slide.sceneGraph;
        ids.forEach((id) => {
          const node = nextSg.nodes[id];
          if (node) {
            nextSg = updateNodeTransform(nextSg, id, {
              x: node.transform.x + dx,
              y: node.transform.y + dy,
            });
          }
        });
        pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: slide.sceneGraph, historyLabel: 'nudge' });
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (ids.length > 0 && mode !== 'poster') {
          const nextSg = ids.reduce((sg, id) => removeNodeFromSceneGraph(sg, id), slide.sceneGraph);
          pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: slide.sceneGraph, historyLabel: 'delete' });
          updateSelection((s) => s.clear());
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === 'g') {
        e.preventDefault();
        if (ids.length >= 2) {
          const { sceneGraph: nextSg, newGroupId } = groupSelectedNodes(slide.sceneGraph, selectedTopLevelIds);
          if (nextSg) {
            pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: slide.sceneGraph, historyLabel: 'group' });
            updateSelection((s) => s.set(newGroupId ? [newGroupId] : []));
          }
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        if (selectedGroupId) {
          const nextSg = ungroupOneLevel(slide.sceneGraph, selectedGroupId);
          pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: slide.sceneGraph, historyLabel: 'ungroup' });
          updateSelection((s) => s.clear());
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mode, pushSceneGraphUpdate, selectedGroupId, selectedTopLevelIds, updateSelection]);

  const handleHover = useCallback((node, isSelectedInGroup, konvaNode, isGroup = false) => {
    if (isDragging || !konvaNode) return;

    setHoveredId(node.id);
    const stage = stageRef.current;
    if (stage) {
      stage.container().style.cursor = 'move';
    }

    if (isGroup) {
      setHoveredGroupId(node.id);
      if (hoverTransformerRef.current) {
        hoverTransformerRef.current.nodes([konvaNode]);
        hoverTransformerRef.current.getLayer()?.batchDraw();
      }
      return;
    }

    if (isSelectedInGroup && (!selectedIds.includes(getRootGroup(node.id, groupIdVsParentMap)) || selectedIds.length > 1)) {
      const groupNode = stageRef.current?.findOne(`#${getRootGroup(node.id, groupIdVsParentMap)}`);
      if (groupNode && hoverTransformerRef.current) {
        hoverTransformerRef.current.nodes([groupNode]);
        hoverTransformerRef.current.getLayer()?.batchDraw();
        setHoveredGroupId(groupNode.id());
      }
      return;
    }

    if (!isSelectedInGroup && (!selectedIds.length || (selectedIds.length === 1 && !selectedIds.includes(node.id)) || selectedIds.length > 1)) {
      if (hoverTransformerRef.current) {
        hoverTransformerRef.current.nodes([konvaNode]);
        hoverTransformerRef.current.getLayer()?.batchDraw();
      }
    }
  }, [isDragging, selectedIds, groupIdVsParentMap]);

  const handleUnhover = useCallback(() => {
    setHoveredId(null); setHoveredGroupId(null);
    document.body.style.cursor = "default";
    hoverTransformerRef.current?.nodes([]);
    hoverTransformerRef.current?.getLayer()?.batchDraw();
  }, []);

  const handleContextMenu = useCallback((e, id, isSelectedInGroup) => {
    e.evt.preventDefault();
    updateSelection(s => s.set(isSelectedInGroup ? getRootGroup(id, groupIdVsParentMap) : id));
    setContextMenu({ x: e.evt.clientX, y: e.evt.clientY });
  }, [updateSelection, groupIdVsParentMap]);

  const renderShape = useCallback((shape, parentGroupId = null) => (
    <RenderShape
      key={shape.id}
      shape={shape}
      isSelected={selectedIds.includes(shape.id)}
      isDragging={isDragging}
      isSelectedInGroup={!!parentGroupId}
      handlers={interactionHandlers}
      onHover={handleHover}
      onUnhover={handleUnhover}
      onContextMenu={handleContextMenu}
      updateSelection={updateSelection}
      groupIdVsParentMap={groupIdVsParentMap}
    />
  ), [selectedIds, isDragging, interactionHandlers, handleHover, handleUnhover, handleContextMenu, updateSelection, groupIdVsParentMap]);

  const renderTree = useMemo(() => activeSlide?.sceneGraph ? sceneGraphToRenderTree(activeSlide.sceneGraph) : [], [activeSlide?.sceneGraph]);
  const getPosterCanvasSize = useCallback(() => ({
    width: canvaDimensionsRef?.current.width || activeSlide?.width || 800,
    height: canvaDimensionsRef?.current.height || activeSlide?.height || 600,
  }), [activeSlide?.width, activeSlide?.height]);

  const getPosterContentBounds = useCallback(() => {
    const { width, height } = getPosterCanvasSize();
    return { x: 0, y: 0, width, height };
  }, [getPosterCanvasSize]);

  const getPosterBlockHeaderHeight = useCallback((node) => {
    if (node?.subType === 'title') return 0;
    const hasHeader = (node?.children || []).some(
      (childId) => activeSlide?.sceneGraph?.nodes?.[childId]?.subType === 'header'
    );
    if (!hasHeader) return 0;
    return node?.properties?.headerHeight ?? activeSlide?.settings?.headerHeight ?? (0.75 * DPI);
  }, [activeSlide?.sceneGraph, activeSlide?.settings?.headerHeight]);

  const getPosterBlockBodyBoundsForRender = useCallback((node, renderedParent) => {
    const headerHeight = getPosterBlockHeaderHeight(node);
    return {
      x: renderedParent.x,
      y: renderedParent.y + headerHeight,
      width: renderedParent.width,
      height: Math.max(0, renderedParent.height - headerHeight),
      headerHeight,
    };
  }, [getPosterBlockHeaderHeight]);

  const getRenderedPosterBlockBounds = useCallback((node, renderedLayout) => {
    return getRenderedPosterBlockBoundsForLayout(
      node,
      renderedLayout,
      activeSlide?.settings?.gap ?? GAP,
      activeSlide?.numCols || 1
    );
  }, [activeSlide?.numCols, activeSlide?.settings?.gap]);

  const getNestedPosterContentLayouts = useCallback((node, renderedParent, layoutStateOverride = null, coordinateSpace = 'local') => {
    if (!node || !renderedParent) return {};

    const contentGap = node.properties?.contentMargin ?? 0;
    const contentNumCols = node.properties?.contentNumCols || 1;
    const contentNumRows = node.properties?.contentNumRows || 1;
    const contentLayoutState = layoutStateOverride || node.properties?.contentLayoutState || {};
    const bodyBounds = getPosterBlockBodyBoundsForRender(node, renderedParent);

    const baseLayouts = computeAllSectionLayouts(
      contentLayoutState,
      { width: bodyBounds.width, height: bodyBounds.height },
      contentNumCols,
      contentNumRows,
      contentGap
    );

    return Object.fromEntries(
      Object.entries(baseLayouts)
        .filter(([id]) => !id.endsWith('-header'))
        .map(([id, layout]) => {
          if (coordinateSpace === 'canvas') {
            return [id, { ...layout, x: layout.x + bodyBounds.x, y: layout.y + bodyBounds.y }];
          }
          return [id, { ...layout, x: layout.x, y: layout.y + bodyBounds.headerHeight }];
        })
    );
  }, [getPosterBlockBodyBoundsForRender]);

  const findPosterCaptionTargetImageId = useCallback((parentNode, renderedParent, canvasPos, sceneGraphOverride = null) => {
    if (!parentNode || !renderedParent) return null;
    const sceneGraph = sceneGraphOverride || latestSceneGraphRef.current || activeSlide?.sceneGraph;

    const nestedRendered = getNestedPosterContentLayouts(parentNode, renderedParent, null, 'canvas');
    const imageNodes = Object.entries(nestedRendered)
      .filter(([id]) => sceneGraph?.nodes?.[id]?.subType === 'imageContainer')
      .map(([id, layout]) => ({ id, ...layout }));

    const target = imageNodes.find((img) => getDistanceToRect(canvasPos, img) < 40);
    return target?.id || null;
  }, [activeSlide?.sceneGraph, getNestedPosterContentLayouts, latestSceneGraphRef]);

  const getPosterInsertionPreview = useCallback((worldPos, cycleIndex = 0, componentType = null) => {
    if (!worldPos) return null;
    const sceneGraph = latestSceneGraphRef.current || activeSlide?.sceneGraph;
    if (!sceneGraph?.nodes) return null;
    const canvasPos = { x: worldPos.x, y: worldPos.y };
    const allRenderedCanvas = Object.values(canvasSections);
    const normalizedType = componentType?.toLowerCase();

    const isContentComponent = ['header', 'text', 'imagecontainer', 'caption'].includes(normalizedType);
    const isLayoutComponent = ['section', 'title'].includes(normalizedType);

    if (isContentComponent) {
      const hoveredSection = allRenderedCanvas.find((section) => {
        const node = sceneGraph.nodes?.[section.id];
        if (!node || (node.subType !== 'section' && node.subType !== 'title')) return false;

        const renderedSection = getRenderedPosterBlockBounds(node, section);
        const bodyBounds = getPosterBlockBodyBoundsForRender(node, renderedSection);
        return canvasPos.x >= renderedSection.x &&
          canvasPos.x <= renderedSection.x + renderedSection.width &&
          canvasPos.y >= bodyBounds.y &&
          canvasPos.y <= bodyBounds.y + bodyBounds.height;
      });

      if (!hoveredSection) return null;

      const node = sceneGraph.nodes?.[hoveredSection.id];
      if (!node) return null;

      const renderedSection = getRenderedPosterBlockBounds(node, hoveredSection);
      const bodyBounds = getPosterBlockBodyBoundsForRender(node, renderedSection);
      if (normalizedType === 'caption') {
        const imageId = findPosterCaptionTargetImageId(node, renderedSection, canvasPos, sceneGraph);
        if (!imageId) return null;
      }

      const nestedRendered = Object.values(getNestedPosterContentLayouts(node, renderedSection, null, 'canvas'));
      const intent = getSectionInsertionIntent(
        canvasPos,
        nestedRendered,
        {
          x: bodyBounds.x,
          y: bodyBounds.y,
          width: bodyBounds.width,
          height: bodyBounds.height,
        },
        false,
        cycleIndex
      );

      const preview = intent ? { ...intent, parentId: node.id } : null;
      console.debug('[CanvasArea] poster-preview-content', {
        componentType: normalizedType,
        sceneGraphSource: latestSceneGraphRef.current ? 'latestSceneGraphRef' : 'activeSlide',
        rootLayoutSource: resizeDragRef.current && !resizeDragRef.current.parentId
          ? 'previewLayoutState'
          : committedRootLayoutState
            ? 'committedRootLayoutState'
            : 'activeSlide.layoutState',
        rootLayoutSummary: summarizeLayoutState((resizeDragRef.current && !resizeDragRef.current.parentId)
          ? previewLayoutStateRef.current
          : (committedRootLayoutState || activeSlide?.layoutState)),
        parentId: node.id,
        preview,
      });
      return preview;
    }

    if (!isLayoutComponent) return null;

    let hasTopTitle = false;
    const renderedSectionsForIntent = allRenderedCanvas.filter((section) => {
      const node = sceneGraph.nodes?.[section.id];
      const isTopTitle = node?.subType === 'title' && section.row < 0.01;
      if (isTopTitle) hasTopTitle = true;
      return !isTopTitle;
    });

    let explicitFallback = null;
    if (!renderedSectionsForIntent.length && allRenderedCanvas.length > 0) {
      const { width, height } = getPosterCanvasSize();
      explicitFallback = { x: 0, y: 0, width, height };
    } else if (!allRenderedCanvas.length) {
      explicitFallback = getPosterContentBounds();
    }

    const preview = getSectionInsertionIntent(
      canvasPos,
      renderedSectionsForIntent,
      explicitFallback,
      hasTopTitle,
      cycleIndex
    );
    console.debug('[CanvasArea] poster-preview-layout', {
      componentType: normalizedType,
      sceneGraphSource: latestSceneGraphRef.current ? 'latestSceneGraphRef' : 'activeSlide',
      rootLayoutSource: resizeDragRef.current && !resizeDragRef.current.parentId
        ? 'previewLayoutState'
        : committedRootLayoutState
          ? 'committedRootLayoutState'
          : 'activeSlide.layoutState',
      rootLayoutSummary: summarizeLayoutState((resizeDragRef.current && !resizeDragRef.current.parentId)
        ? previewLayoutStateRef.current
        : (committedRootLayoutState || activeSlide?.layoutState)),
      renderedSectionCount: renderedSectionsForIntent.length,
      preview,
    });
    return preview;
  }, [activeSlide?.layoutState, activeSlide?.sceneGraph, canvasSections, committedRootLayoutState, findPosterCaptionTargetImageId, getNestedPosterContentLayouts, getPosterBlockBodyBoundsForRender, getPosterCanvasSize, getPosterContentBounds, getRenderedPosterBlockBounds, latestSceneGraphRef]);

  const canvasSections = useMemo(() => {
    const posterGap = activeSlide?.settings?.gap ?? GAP;
    const isRootResize = resizeDragRef.current && !resizeDragRef.current.parentId;
    const rootState = isRootResize ? previewLayoutState : (committedRootLayoutState || activeSlide?.layoutState || {});
    return computeAllSectionLayouts(
      rootState,
      getPosterCanvasSize(),
      activeSlide?.numCols || 1,
      activeSlide?.numRows || 1,
      posterGap
    );
  }, [activeSlide, committedRootLayoutState, getPosterCanvasSize, previewLayoutState]);

  triggerPreviewUpdateRef.current = () => {
    if (lastDragHoverPosRef.current) {
      const preview = getPosterInsertionPreview(lastDragHoverPosRef.current, groupCycleIndexRef.current, currentDragComponentTypeRef.current);
      setPosterInsertionPreview(preview?.type === 'empty' ? null : preview);
    }
  };

  const handleStageMouseMove = (e) => {
    handleMouseMove(e);

    if (resizeDragRef.current) {
      e.evt.preventDefault();
      const stage = stageRef.current;
      const pointer = stage?.getPointerPosition();
      if (!stage || !pointer) return;

      const worldPos = pointerToWorld(stage, pointer);
      if (!worldPos) return;

      const dragInfo = resizeDragRef.current;
      const { handle, startPos, initialLayoutState, colWidth, rowHeight, gap } = dragInfo;
      const isVertical = handle.orientation === 'vertical';
      const deltaPx = isVertical ? (worldPos.x - startPos.x) : (worldPos.y - startPos.y);
      const unitSize = isVertical ? (colWidth + gap) : (rowHeight + gap);
      const deltaGridUnits = deltaPx / unitSize;

      const nextLayout = applyHandleResize(
        initialLayoutState,
        handle,
        deltaGridUnits,
        colWidth,
        rowHeight
      );

      const finalLayout = nextLayout || initialLayoutState;
      setPreviewLayoutState(finalLayout);
      previewLayoutStateRef.current = finalLayout;
      return;
    }

    if (imageCaptionResizeRef.current) {
        const stage = stageRef.current;
        const pointer = stage.getPointerPosition();
        const transform = stage.getAbsoluteTransform().copy().invert();
        const currentPos = transform.point(pointer);
        const deltaY = currentPos.y - imageCaptionResizeRef.current.startY;
      const newHeight = Math.max(10, imageCaptionResizeRef.current.initialHeight - deltaY);
        handleUpdateNodeProperties(imageCaptionResizeRef.current.captionNodeId, { captionHeight: newHeight });
        return;
    }

    if (!isSelecting) return;
    const stage = stageRef.current;
    const pointer = stage.getPointerPosition();
    const world = pointerToWorld(stage, pointer);
    if (!world) return;

    selectionAreaRef.current.x2 = world.x;
    selectionAreaRef.current.y2 = world.y;

    const rect = selectionRectRef.current;
    rect.visible(true);
    rect.setAttrs({
      x: Math.min(selectionAreaRef.current.x1, selectionAreaRef.current.x2),
      y: Math.min(selectionAreaRef.current.y1, selectionAreaRef.current.y2),
      width: Math.abs(selectionAreaRef.current.x2 - selectionAreaRef.current.x1),
      height: Math.abs(selectionAreaRef.current.y2 - selectionAreaRef.current.y1),
    });
    rect.getLayer().batchDraw();
  };

  const handleStageMouseUp = (e) => {
    if (resizeDragRef.current) {
        const { parentId } = resizeDragRef.current;
        const finalLayout = previewLayoutStateRef.current;
        if (finalLayout) {
          if (parentId) {
            handleUpdateNodeProperties(parentId, { contentLayoutState: finalLayout });
          } else {
            committedRootLayoutRef.current = finalLayout;
            console.debug('[CanvasArea] poster-root-resize-commit', {
              activeSlideId: activeSlide?.id,
              finalLayout: summarizeLayoutState(finalLayout),
              activeLayoutBeforeCommit: summarizeLayoutState(activeSlide?.layoutState),
            });
            onResizeLayout(finalLayout);
          }
        }
        resizeDragRef.current = null;
        setPreviewLayoutState(null);
        previewLayoutStateRef.current = null;
        setIsDragging(false);
        return;
    }
    if (imageCaptionResizeRef.current) {
        imageCaptionResizeRef.current = null;
        setIsDragging(false);
        return;
    }
    handleMouseUp(e, isSelecting);
    setIsSelecting(false);
  };

  const renderScene = () => {
    const offsetX = 0, offsetY = 0;
    if (mode === 'poster') {
      const sceneGraph = latestSceneGraphRef.current || activeSlide.sceneGraph;
      const rootNode = sceneGraph?.nodes?.[sceneGraph?.root];
      if (!rootNode) return null;
      if (!(rootNode.children || []).length) {
        return <RenderEmptyCanvas width={canvaDimensionsRef.current.width} height={canvaDimensionsRef.current.height} invScale={1 / (zoom / 100)} brand={brand} setFloatingMenu={setFloatingMenu} stageRef={stageRef} offsetX={offsetX} offsetY={offsetY} />;
      }
      return rootNode.children.map(nid => {
        const node = sceneGraph.nodes[nid];
        if (node.subType === 'section' || node.subType === 'title') {
          return <RenderPosterLayoutBlock 
            key={node.id} node={node} activeSlide={activeSlide} canvasSections={canvasSections} 
            getPosterContentBounds={getPosterContentBounds}
            getPosterBlockHeaderHeight={getPosterBlockHeaderHeight}
            getNestedRenderedContentLayouts={getNestedPosterContentLayouts}
            updateSelection={updateSelection} selectedIds={selectedIds} zoom={zoom} brand={brand} editingNodeId={editingNodeId}
            setFloatingMenu={setFloatingMenu} setEditingNodeId={setEditingNodeId} setEditingNodeLayout={setEditingNodeLayout} 
            setEditingNodeProps={setEditingNodeProps} handleUpdateNodeProperties={handleUpdateNodeProperties} 
            onAttachCaption={onAttachCaption} setIsDragging={setIsDragging} stageRef={stageRef} 
            imageCaptionResizeRef={imageCaptionResizeRef} previewLayoutState={previewLayoutState} resizeDragRef={resizeDragRef} 
            offsetX={offsetX} offsetY={offsetY} isPreviewing={isPreviewing}
          />;
        }
        return null;
      });
    }

    return renderTree.map((item) => {
      if (item.type === 'group') {
        groupIdVsParentMap[item.id] = null;
        return <RenderGroup 
          key={item.id} group={item} selectedIds={selectedIds} selectedGroupId={selectedGroupId} isDragging={isDragging} 
          handlers={interactionHandlers} groupIdVsParentMap={groupIdVsParentMap} onHover={handleHover} 
          onUnhover={handleUnhover} onContextMenu={handleContextMenu} updateSelection={updateSelection} renderShape={renderShape}
        />;
      }
      return renderShape(item.shape);
    });
  };

  const shapes = useMemo(() => activeSlide?.sceneGraph ? Object.values(activeSlide.sceneGraph.nodes).filter(n => n.type !== 'group' && n.type !== 'root') : [], [activeSlide?.sceneGraph]);
  const selectedShape = selectedIds.length === 1 ? shapes.find(s => s.id === selectedIds[0]) : null;

  const handleUpdateShape = (updates) => {
    if (!selectedShape) return;
    const nextSg = updateNodeProperties(activeSlide.sceneGraph, selectedShape.id, updates);
    pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: activeSlide.sceneGraph, historyLabel: "update-properties" });
  };

  const handleArrange = (type) => {
    if (selectedIds.length === 0) return;
    const stage = stageRef.current;
    const selectedNodes = selectedIds.map(id => stage.findOne(`#${id}`)).filter(Boolean);
    if (selectedNodes.length === 0) return;

    if (type === 'toBack') selectedNodes.forEach(n => n.moveToBottom());
    else if (type === 'toFront') selectedNodes.forEach(n => n.moveToTop());
    else if (type === 'backward') selectedNodes.forEach(n => n.moveDown());
    else if (type === 'forward') selectedNodes.forEach(n => n.moveUp());

    // Sync sceneGraph order
    const parentId = activeSlide.sceneGraph.root;
    const parent = activeSlide.sceneGraph.nodes[parentId];
    if (!parent) return;
    
    const children = [...parent.children];
    const movedIds = selectedIds.filter(id => children.includes(id));
    if (!movedIds.length) return;

    const newChildren = children.filter(id => !movedIds.includes(id));
    if (type === 'toBack') newChildren.unshift(...movedIds);
    else if (type === 'toFront') newChildren.push(...movedIds);
    else if (type === 'backward' || type === 'forward') {
        // Complex reordering for single level - for now we just rely on Konva visual z-index
        // but ideally we sync the sceneGraph children array.
    }

    const nextSg = {
        ...activeSlide.sceneGraph,
        nodes: {
            ...activeSlide.sceneGraph.nodes,
            [parentId]: { ...parent, children: newChildren }
        }
    };
    pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: activeSlide.sceneGraph, historyLabel: "arrange" });
  };

  const handleFlip = (dir) => {
    if (!selectedShape) return;
    const updates = dir === 'horizontal' 
      ? { scaleX: (selectedShape.transform?.scaleX || 1) * -1 }
      : { scaleY: (selectedShape.transform?.scaleY || 1) * -1 };
    handleUpdateShape(updates);
  };

  const handleAction = (action, payload) => {
    if (action === 'delete') {
      const nextSg = selectedIds.reduce((sg, id) => removeNodeFromSceneGraph(sg, id), activeSlide.sceneGraph);
      pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: activeSlide.sceneGraph, historyLabel: "delete" });
      updateSelection(s => s.clear());
    } else if (action === 'duplicate') {
      // Duplication logic can be added here
    } else if (action === 'add-layout') {
      // Use onInsertSection with empty insertion so reducer picks default placement
      const { type } = payload;
      onInsertSection?.({ type: 'empty' }, { subType: type });
    } else if (action === 'add-content') {
      const { type, nodeId } = payload;
      // onInsertContent(parentId, contentType, insertion, options)
      onInsertContent?.(nodeId, type, null, {});
    }
  };
  const handleDrop = (e) => {
    e.preventDefault();
    if (mode === 'poster' && isCanvasSizeEditing) return;
    setPosterInsertionPreview(null);

    const posterComponent = mode === 'poster'
      ? readPosterComponentDrop(e.dataTransfer)
      : null;

    if (posterComponent?.componentType === 'section' || posterComponent?.componentType === 'title') {
      const worldPos = getDropWorldPosition(stageRef.current, e);
      const preview = getPosterInsertionPreview(worldPos, groupCycleIndexRef.current, posterComponent.componentType);
      const insertion = preview?.insertion || { type: "empty" };
      if (onInsertSection) {
        onInsertSection(insertion, { subType: posterComponent.componentType });
      } else {
        onAddSection?.(null, null, { subType: posterComponent.componentType });
      }
      return;
    }

    if (['header', 'text', 'imageContainer', 'caption'].includes(posterComponent?.componentType)) {
        const worldPos = getDropWorldPosition(stageRef.current, e);
      const preview = getPosterInsertionPreview(worldPos, groupCycleIndexRef.current, posterComponent.componentType);

        if (posterComponent.componentType === 'caption') {
            const parentId = preview?.parentId;
            const renderedParent = canvasSections[parentId];
        const sceneGraph = latestSceneGraphRef.current || activeSlide.sceneGraph;
        const parentNode = parentId ? sceneGraph.nodes[parentId] : null;
      const imageId = findPosterCaptionTargetImageId(parentNode, renderedParent, worldPos, sceneGraph);
            if (imageId && onAttachCaption) {
                onAttachCaption(imageId);
            }
            return;
        }

        const insertion = preview?.insertion || { type: "empty" };
        const parentId = preview?.parentId;

        if (parentId && onInsertContent) {
            onInsertContent(parentId, posterComponent.componentType, insertion);
        }
        return;
    }

    const data = e.dataTransfer.getData("application/json");
    if (!data) return;

    try {
      const shape = JSON.parse(data);
      const pos = getDropWorldPosition(stageRef.current, e);

      if (pos) {
        shape.x = pos.x - (shape.width / 2);
        shape.y = pos.y - (shape.height / 2);
      }

      const nextSg = addNodeToSceneGraph(activeSlide.sceneGraph, shape);
      pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: activeSlide.sceneGraph, historyLabel: "add-object" });
    } catch (err) {
      console.error("Failed to drop shape", err);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (mode === 'poster' && isCanvasSizeEditing) {
      e.dataTransfer.dropEffect = "none";
      return;
    }
    if (mode === 'poster' && dataTransferHasPosterComponent(e.dataTransfer)) {
      e.dataTransfer.dropEffect = "copy";
      
      const isCtrlOrCmd = e.ctrlKey || e.metaKey;
      if (isCtrlOrCmd !== lastModifierRef.current.ctrl) {
        if (isCtrlOrCmd) {
          groupCycleIndexRef.current += 1;
        }
        lastModifierRef.current.ctrl = isCtrlOrCmd;
      }
      
      const worldPos = getDropWorldPosition(stageRef.current, e);
      lastDragHoverPosRef.current = worldPos;
      
      const componentType = readComponentTypeFromMime(e.dataTransfer);
      currentDragComponentTypeRef.current = componentType;

      const preview = getPosterInsertionPreview(worldPos, groupCycleIndexRef.current, componentType);
      console.debug('[CanvasArea] poster-drag-over-preview', {
        componentType,
        worldPos,
        cycleIndex: groupCycleIndexRef.current,
        preview,
      });
      setPosterInsertionPreview(preview?.type === "empty" ? null : preview);
    }
  };

  const handleDragLeave = (e) => {
    if (mode === 'poster') {
      setPosterInsertionPreview(null);
    }
  };

  const handleDblClick = (e) => {
    if (mode === 'poster') {
      const node = e.target;
      if (node && node.name() === 'poster-text') {
        // Logic to trigger edit on double click
      }
    }
  };

  const renderResizeHandles = () => {
    if (isPreviewing) return null;
    if (mode !== 'poster' || isCanvasSizeEditing || !activeSlide?.layoutState) return null;
    const sceneGraph = latestSceneGraphRef.current || activeSlide?.sceneGraph;
    
    const allHandles = [];
    const posterGap = activeSlide?.settings?.gap ?? GAP;

    // 1. Root Poster Handles
    if (Object.keys(canvasSections).length) {
        const colWidth = calculateColWidth(activeSlide.width, activeSlide.numCols, posterGap);
        const rowHeight = calculateRowHeight(activeSlide.height, activeSlide.numRows, posterGap);

        const rootHandles = computeResizeHandles(
          (!resizeDragRef.current?.parentId ? previewLayoutState : null) || committedRootLayoutState || activeSlide.layoutState,
            canvasSections,
            colWidth,
            rowHeight,
            posterGap
        );
        allHandles.push(...rootHandles.map(h => ({ ...h, parentId: null })));
    }

    // 2. Nested Handles for Sections/Titles
    if (!sceneGraph?.nodes) return null;
    const nodes = Object.values(sceneGraph.nodes);
    nodes.forEach(node => {
        if (node.subType === 'section' || node.subType === 'title') {
            const contentLayoutState = node.properties?.contentLayoutState || {};
            if (Object.keys(contentLayoutState).length < 2) return;

            const renderedParentCanvas = canvasSections[node.id];
            if (!renderedParentCanvas) return;

            const effectiveParentCanvas = getRenderedPosterBlockBounds(node, renderedParentCanvas);
            const contentMargin = node.properties?.contentMargin ?? 0;
            const bodyBounds = getPosterBlockBodyBoundsForRender(node, effectiveParentCanvas);

            const contentNumCols = node.properties?.contentNumCols || 1;
            const contentNumRows = node.properties?.contentNumRows || 1;

            const renderedContentCanvas = getNestedPosterContentLayouts(
                node,
                effectiveParentCanvas,
                (resizeDragRef.current?.parentId === node.id ? previewLayoutState : null) || contentLayoutState,
                'canvas'
            );

            const nestedHandles = computeResizeHandles(
                (resizeDragRef.current?.parentId === node.id ? previewLayoutState : null) || contentLayoutState,
                renderedContentCanvas,
                calculateColWidth(bodyBounds.width, contentNumCols, contentMargin),
                calculateRowHeight(bodyBounds.height, contentNumRows, contentMargin),
                contentMargin
            );

            allHandles.push(...nestedHandles.map(h => ({ ...h, parentId: node.id })));
        }
    });

    return allHandles.map(handle => (
      <ResizeHandle
        key={`${handle.parentId || 'root'}-${handle.id}`}
        handle={handle}
        offsetX={0}
        offsetY={0}
        onDragStart={(h, e) => {
            e.cancelBubble = true;
            const stage = stageRef.current;
            stage?.setPointersPositions?.(e?.evt || e);
            const pointer = stage?.getPointerPosition();
            const worldPos = pointerToWorld(stage, pointer);
            if (!worldPos) return;

            const parentNode = handle.parentId ? sceneGraph.nodes[handle.parentId] : null;
            const posterGap = handle.parentId ? (parentNode?.properties?.contentMargin ?? 0) : (activeSlide.settings?.gap ?? GAP);
            const numCols = parentNode ? (parentNode.properties?.contentNumCols || 1) : activeSlide.numCols;
            const numRows = parentNode ? (parentNode.properties?.contentNumRows || 1) : activeSlide.numRows;

            let parentBounds;
            if (parentNode) {
              const renderedParent = canvasSections[handle.parentId];
              const bodyBounds = getPosterBlockBodyBoundsForRender(parentNode, renderedParent);
              parentBounds = bodyBounds;
            } else {
              parentBounds = { width: activeSlide.width, height: activeSlide.height };
            }

            resizeDragRef.current = {
                handle: h,
                parentId: handle.parentId,
                initialLayoutState: handle.parentId ? (sceneGraph.nodes[handle.parentId]?.properties?.contentLayoutState || {}) : (committedRootLayoutState || activeSlide.layoutState || {}),
                startPos: worldPos,
                colWidth: calculateColWidth(parentBounds.width, numCols, posterGap),
                rowHeight: calculateRowHeight(parentBounds.height, numRows, posterGap),
                gap: posterGap,
            };
            setPreviewLayoutState(resizeDragRef.current.initialLayoutState);
            previewLayoutStateRef.current = resizeDragRef.current.initialLayoutState;
            setIsDragging(true);
        }}
        zoom={zoom}
      />
    ));
  };

  const renderPosterInsertionPreview = () => {
    if (mode !== 'poster' || !posterInsertionPreview) {
      return null;
    }

    if (posterInsertionPreview.type === "empty" && !posterInsertionPreview.parentId) {
      return null;
    }

    return (
      <Group name="export-ignore" listening={false} x={0} y={0}>
        <Rect
          {...posterInsertionPreview.affectedBounds}
          fill={brand.surfaceLight}
          opacity={0.35}
        />
        <Line
          points={[
            posterInsertionPreview.guideLine.x1,
            posterInsertionPreview.guideLine.y1,
            posterInsertionPreview.guideLine.x2,
            posterInsertionPreview.guideLine.y2,
          ]}
          stroke={brand.accent}
          strokeWidth={2 / (zoom / 100)}
        />
        <Circle
          x={posterInsertionPreview.plusPoint.x}
          y={posterInsertionPreview.plusPoint.y}
          radius={9 / (zoom / 100)}
          fill={brand.slideActive}
        />
        <Text
          text="+"
          x={posterInsertionPreview.plusPoint.x - (5 / (zoom / 100))}
          y={posterInsertionPreview.plusPoint.y - (8 / (zoom / 100))}
          width={10 / (zoom / 100)}
          height={14 / (zoom / 100)}
          align="center"
          verticalAlign="middle"
          fill={brand.white}
          fontSize={14 / (zoom / 100)}
          fontStyle="bold"
        />
      </Group>
    );
  };

  const handleUpdateNodeProperties = (id, props) => {
    const nextSg = updateNodeProperties(latestSceneGraphRef.current || activeSlide.sceneGraph, id, props);
    pushSceneGraphUpdate(nextSg);
  };

  const { MessageBoxPortal } = useMessageBox();

  return (
    <div className="flex-1 flex items-center justify-center h-screen relative" ref={containerRef} style={{ overflow: "hidden" }} onDrop={handleDrop} onDragOver={handleDragOver} onDragLeave={handleDragLeave}>
      {showRuler && containerRef.current && <Ruler stageRef={stageRef} containerRef={containerRef} cameraKey={`${stagePosition.x},${stagePosition.y},${scaleRef.current}`} guides={guides} setGuides={setGuides} unit={canvasSize?.unit || "px"} />}
      {resizeTooltip && <ResizeTooltip data={resizeTooltip} containerRef={containerRef} />}
      {floatingMenu && (() => {
        const { x, y, ...rest } = floatingMenu;
        const menuNode = floatingMenu.nodeId === 'root'
          ? null
          : activeSlide?.sceneGraph?.nodes?.[floatingMenu.nodeId];
        const menuChildren = (menuNode?.children || [])
          .map((id) => activeSlide?.sceneGraph?.nodes?.[id])
          .filter(Boolean);
        const hasExistingHeader = menuChildren.some((child) => child?.subType === 'header');
        const hideHeaderOption = menuNode?.subType === 'title' || hasExistingHeader;
        return (
          <FloatingContentMenu 
            {...rest}
            anchorX={x}
            anchorY={y}
            hasHeader={hideHeaderOption}
            onSelect={(type) => {
              if (floatingMenu.menuType === 'layout') {
                  handleAction('add-layout', { type, nodeId: floatingMenu.nodeId });
              } else {
                  handleAction('add-content', { type, nodeId: floatingMenu.nodeId });
              }
            }}
            onClose={() => setFloatingMenu(null)} 
          />
        );
      })()}
      
      <Stage width={viewport.w} height={viewport.h} ref={stageRef} scaleX={scaleRef.current} scaleY={scaleRef.current} x={stagePosition.x} y={stagePosition.y} onMouseDown={handleMouseDown} onMouseMove={handleStageMouseMove} onMouseUp={handleStageMouseUp} onDblClick={handleDblClick}>
        <Layer>
          <Rect x={0} y={0} width={canvaDimensionsRef?.current.width} height={canvaDimensionsRef?.current.height} fill={canvaColour} ref={canvaRef} name="canvas-background" listening={false} />
          {mode === 'poster' && activeSlide.backgroundImage && <CanvasBackgroundImage url={activeSlide.backgroundImage} width={canvaDimensionsRef.current.width} height={canvaDimensionsRef.current.height} x={0} y={0} />}
          <Transformer ref={canvaTransformerRef} />
        </Layer>
        <Layer listening={!isCanvasSizeEditing}>
          {renderScene()}
          {renderResizeHandles()}
          {renderPosterInsertionPreview()}
          <Transformer 
            ref={transformerRef} 
            visible={(!isDragging) && (selectedIds.length > 0) && (!isPreviewing) && (!isAdjusting)}
            rotateEnabled={mode !== 'poster'}
            enabledAnchors={mode === 'poster' ? [] : undefined}
            borderEnabled={true}
            rotationSnaps={[0, 90, 180, 270, 360, -90, -180, -270, -360]}
            rotationSnapTolerance={5}
            rotateAnchorCursor={ROTATE_CURSOR}
            borderStroke={mode === 'poster' ? CANVAS_BORDER_GREEN : (selectedGroupId ? TRANSFORMER_GROUP : TRANSFORMER_PRIMARY)}
            borderStrokeWidth={mode === 'poster' ? 1 : 1.5}
            borderStrokeOpacity={0.9}
            anchorSize={mode === 'poster' ? 0 : 7}
            anchorFill={selectedGroupId ? TRANSFORMER_GROUP : TRANSFORMER_PRIMARY}
            anchorStroke={ANCHOR_WHITE}
            anchorStrokeWidth={1}
            anchorCornerRadius={4}
            innerStroke={INNER_STROKE_WHITE}
            rotateAnchorOffset={18}
            rotateAnchorStroke={selectedGroupId ? TRANSFORMER_GROUP_DARK : ANCHOR_GREEN}
            rotateAnchorFill={selectedGroupId ? TRANSFORMER_GROUP_DARK : ANCHOR_GREEN}
            anchorStyleFunc={(anchor) => {
              if (anchor.hasName("top-center") || anchor.hasName("bottom-center")) {
                anchor.width(16);
                anchor.height(4);
                anchor.offsetX(8);
                anchor.offsetY(2);
                anchor.fill(ANCHOR_WHITE);
                anchor.stroke(selectedGroupId ? TRANSFORMER_GROUP : TRANSFORMER_PRIMARY);
                anchor.strokeWidth(1);
                anchor.cornerRadius(2);
              }
              if (anchor.hasName("middle-left") || anchor.hasName("middle-right")) {
                anchor.width(4);
                anchor.height(16);
                anchor.offsetX(2);
                anchor.offsetY(8);
                anchor.fill(ANCHOR_WHITE);
                anchor.stroke(selectedGroupId ? TRANSFORMER_GROUP : TRANSFORMER_PRIMARY);
                anchor.strokeWidth(1);
                anchor.cornerRadius(2);
              }
              if (
                anchor.hasName("top-left") ||
                anchor.hasName("top-right") ||
                anchor.hasName("bottom-left") ||
                anchor.hasName("bottom-right")
              ) {
                anchor.width(7);
                anchor.height(7);
                anchor.offsetX(3.5);
                anchor.offsetY(3.5);
                anchor.fill(selectedGroupId ? TRANSFORMER_GROUP : TRANSFORMER_PRIMARY);
                anchor.stroke(ANCHOR_WHITE);
                anchor.strokeWidth(1);
                anchor.cornerRadius(3.5);
              }
            }}
          />
          <Transformer 
            ref={draggingTransformerRef} 
            visible={isDragging}
            rotateEnabled={false}
            enabledAnchors={[]}
            borderEnabled={true}
            borderStroke={TRANSFORMER_ACCENT}
            borderStrokeWidth={2}
            borderStrokeOpacity={0.7}
            borderDash={[]}
            listening={false}
          />
          <Transformer 
            ref={hoverTransformerRef} 
            rotateEnabled={false}
            enabledAnchors={[]}
            borderEnabled={true}
            borderStroke={hoveredGroupId ? TRANSFORMER_GROUP : TRANSFORMER_ACCENT}
            borderStrokeWidth={1.5}
            borderStrokeOpacity={0.9}
            borderDash={[]}
            listening={false}
            shouldOverdrawWholeArea={false}
          />
        </Layer>
        {showGuidelines && <AlignmentGuides stageRef={stageRef} selectedIds={selectedIds} allShapes={shapes} canvasWidth={canvaDimensionsRef.current.width} canvasHeight={canvaDimensionsRef.current.height} canvasOffsetX={0} canvasOffsetY={0} enabled={showGuidelines} />}
        {showGrid && <Layer listening={false}><Grid stageRef={stageRef} gridSize={gridSize} canvasOffsetX={0} canvasOffsetY={0} /></Layer>}
        <Layer><Rect ref={selectionRectRef} fill={SELECTION_FILL} stroke={SELECTION_STROKE} strokeWidth={1} visible={false} /></Layer>
        {editingNodeId && editingNodeLayout && (
          <Layer><InPlaceEditor initialText={activeSlide.sceneGraph.nodes[editingNodeId]?.properties?.text || ""} x={editingNodeLayout.x} y={editingNodeLayout.y} width={editingNodeLayout.width} height={editingNodeLayout.height} {...editingNodeProps} onSave={(text) => { handleUpdateNodeProperties(editingNodeId, { text }); setEditingNodeId(null); }} onCancel={() => setEditingNodeId(null)} /></Layer>
        )}
      </Stage>
      {contextMenu && selectedShape && <ShapeContextMenu position={contextMenu} onClose={() => setContextMenu(null)} selectedShape={selectedShape} onUpdateShape={handleUpdateShape} onAction={handleAction} />}
      {showTransformPanel && selectedShape && <TransformPanel shape={selectedShape} position={frozenTransformPosRef.current} onUpdate={handleUpdateShape} onClose={() => setShowTransformPanel(false)} />}
      <MessageBoxPortal />
    </div>
  );
};

export default CanvasArea;
