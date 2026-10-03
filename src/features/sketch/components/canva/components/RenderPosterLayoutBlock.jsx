import React from 'react';
import { Circle, Group, Rect, Text } from 'react-konva';

import {
  GAP,
  ImageNode,
  SectionNode,
  TextNode,
  TitleNode,
} from '@/features/poster';

import {
  getRenderedPosterBlockBoundsForLayout,
} from '../canvasAreaUtils';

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
  onRequestAddImage,
  frameSizesRef,
  stageRef,
  previewLayoutState,
  resizeDragRef,
  offsetX,
  offsetY,
  isPreviewing,
  isExporting,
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
    .map((childId) => activeSlide.sceneGraph.nodes[childId])
    .filter(Boolean);
  const captionByImageId = childNodes.reduce((accumulator, childNode) => {
    if (childNode.subType === 'caption' && childNode.properties?.imageId) {
      accumulator[childNode.properties.imageId] = childNode;
    }
    return accumulator;
  }, {});

  const headerNode = node.subType === 'title' ? null : childNodes.find((childNode) => childNode.subType === 'header');
  const contentLayoutState = node.properties?.contentLayoutState || {};
  const headerHeight = getPosterBlockHeaderHeight(node);
  const currentPreviewState = resizeDragRef.current?.parentId === node.id ? previewLayoutState : null;
  const renderedContent = getNestedRenderedContentLayouts(node, layout, currentPreviewState, 'local');

  const onBlockClick = (event) => {
    event.cancelBubble = true;
    const isMulti = event.evt.shiftKey || event.evt.ctrlKey || event.evt.metaKey;
    updateSelection((selectionState) => {
      if (!isMulti) selectionState.set(node.id);
      else selectionState.toggle(node.id);
    });
  };

  const onPlusClick = (event, menuType = 'content') => {
    event.cancelBubble = true;
    const stage = stageRef.current;
    if (!stage) return;
    const containerRect = stage.container().getBoundingClientRect();
    const pointerPos = stage.getPointerPosition();
    if (!pointerPos) return;
    setFloatingMenu({
      x: containerRect.left + pointerPos.x,
      y: containerRect.top + pointerPos.y,
      nodeId: node.id,
      menuType,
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
      isExporting={isExporting}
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
          text={headerNode.properties?.text || 'HEADER'}
          fontSize={headerNode.properties?.fontSize}
          fontWeight={headerNode.properties?.fontWeight}
          fontFamily={headerNode.properties?.fontFamily}
          textColor={headerNode.properties?.textColor || node.properties?.headerTextColor || '#ffffff'}
          backgroundFill={node.properties?.headerColor || 'transparent'}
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
              textColor: headerNode.properties?.textColor || node.properties?.headerTextColor || '#ffffff',
              backgroundFill: node.properties?.headerColor || 'transparent',
              paddingLeft: headerNode.properties?.paddingLeft ?? 10,
              paddingRight: headerNode.properties?.paddingRight ?? 10,
              paddingTop: headerNode.properties?.paddingTop ?? 10,
              paddingBottom: headerNode.properties?.paddingBottom ?? 10,
            });
          }}
          isSelected={selectedIds.includes(headerNode.id)}
          isEditing={editingNodeId === headerNode.id}
          onClick={(event) => {
            event.cancelBubble = true;
            const isMulti = event.evt.shiftKey || event.evt.ctrlKey || event.evt.metaKey;
            updateSelection((selectionState) => {
              if (!isMulti) selectionState.set(headerNode.id);
              else selectionState.toggle(headerNode.id);
            });
          }}
          zoom={zoom}
          isExporting={isExporting}
        />
      )}

      {Object.entries(renderedContent).map(([childId, childLayout]) => {
        const childNode = activeSlide.sceneGraph.nodes[childId];
        if (!childNode) return null;

        if (childNode.subType === 'imageContainer') {
          const hasCaption = Boolean(captionByImageId[childNode.id]);
          // Remember this frame's layout size so the side panel's "Change image" can open the same
          // Add-image menu with the right frame (see CanvasArea.requestAddImageForNode).
          if (frameSizesRef) frameSizesRef.current[childNode.id] = { widthPx: childLayout.width, heightPx: childLayout.height };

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
                height={childLayout.height}
                isSelected={selectedIds.includes(childNode.id) && !isPreviewing}
                zoom={zoom}
                isExporting={isExporting}
                onUpdateProperties={(props) => handleUpdateNodeProperties(childNode.id, props)}
                onAttachCaption={() => onAttachCaption?.(childNode.id)}
                onRequestAddImage={onRequestAddImage ? (info) => onRequestAddImage({ nodeId: childNode.id, ...info }) : undefined}
                hasCaption={hasCaption}
                onClick={(event) => {
                  event.cancelBubble = true;
                  const isMulti = event.evt.shiftKey || event.evt.ctrlKey || event.evt.metaKey;
                  updateSelection((selectionState) => {
                    if (!isMulti) selectionState.set(childNode.id);
                    else selectionState.toggle(childNode.id);
                  });
                }}
              />
            </Group>
          );
        }

        if (childNode.subType === 'caption') {
          return (
            <TextNode
              key={childNode.id}
              id={childNode.id}
              subType="caption"
              x={childLayout.x}
              y={childLayout.y}
              width={childLayout.width}
              height={childLayout.height}
              isSelected={selectedIds.includes(childNode.id) && !isPreviewing}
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
                  height: childLayout.height,
                });
                setEditingNodeProps({
                  fontSize: childNode.properties?.fontSize || 24,
                  fontFamily: childNode.properties?.fontFamily || 'Roboto',
                  fontWeight: childNode.properties?.fontWeight || 'bold',
                  fontStyle: childNode.properties?.fontStyle,
                  textDecoration: childNode.properties?.textDecoration,
                  textAlign: childNode.properties?.textAlign || 'left',
                  verticalAlign: childNode.properties?.verticalAlign || 'top',
                  lineHeight: childNode.properties?.lineHeight || 1,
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
              onClick={(event) => {
                event.cancelBubble = true;
                const isMulti = event.evt.shiftKey || event.evt.ctrlKey || event.evt.metaKey;
                updateSelection((selectionState) => {
                  if (!isMulti) selectionState.set(childNode.id);
                  else selectionState.toggle(childNode.id);
                });
              }}
              zoom={zoom}
              isExporting={isExporting}
            />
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
                  height: childLayout.height,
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
              onClick={(event) => {
                event.cancelBubble = true;
                const isMulti = event.evt.shiftKey || event.evt.ctrlKey || event.evt.metaKey;
                updateSelection((selectionState) => {
                  if (!isMulti) selectionState.set(childNode.id);
                  else selectionState.toggle(childNode.id);
                });
              }}
              zoom={zoom}
              isExporting={isExporting}
            />
          );
        }

        if (childNode.subType === 'empty') {
          if (isExporting) return null; // Don't show dashed borders/plus button in exports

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
                onClick={(event) => onPlusClick(event)}
                onMouseEnter={(event) => {
                  const stage = event.target.getStage();
                  if (stage) stage.container().style.cursor = 'pointer';
                }}
                onMouseLeave={(event) => {
                  const stage = event.target.getStage();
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

export default RenderPosterLayoutBlock;