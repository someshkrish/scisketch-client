import React from 'react';
import { Group } from 'react-konva';

import { getRootGroup } from '../canvasAreaUtils';

const RenderGroup = React.memo(({
  group,
  parentGroupId = null,
  selectedIds,
  selectedGroupId,
  isDragging,
  handlers,
  groupIdVsParentMap,
  isolationRootId = null,
  onHover,
  onUnhover,
  onContextMenu,
  updateSelection,
  renderShape,
}) => {
  const {
    handleDragStart,
    handleDragMove,
    handleDragEnd,
    handleTransform,
    handleTransformStart,
    handleTransformEnd,
  } = handlers;

  // Phase 9b -- a direct child of the isolation root behaves like a
  // top-level group (draggable, selects itself) even though it's still
  // structurally nested; anything deeper stays governed normally.
  const isNestedGroup = parentGroupId != null && parentGroupId !== isolationRootId;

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
      visible={group.properties?.visible !== false}
      opacity={group.properties?.opacity ?? 1}
      draggable={!group.properties?.locked && !isNestedGroup}
      onDragStart={(event) => {
        if (!isNestedGroup) handleDragStart(event, group.id, 'group');
      }}
      onDragMove={(event) => {
        if (!isNestedGroup) handleDragMove(event, group.id, 'group');
      }}
      onDragEnd={() => {
        if (!isNestedGroup) handleDragEnd();
      }}
      onTransformStart={() => handleTransformStart()}
      onTransform={(event) => handleTransform(event, group.id, 'group')}
      onTransformEnd={() => handleTransformEnd()}
      onClick={(event) => {
        // Phase 9b -- see RenderShape's identical comment: stops this
        // group's own resolution from being overwritten by an ancestor
        // Group's onClick also firing via bubbling.
        event.cancelBubble = true;
        const isMulti = event.evt.shiftKey || event.evt.ctrlKey || event.evt.metaKey;
        updateSelection((selectionState) => {
          const rootId = getRootGroup(group.id, groupIdVsParentMap, isolationRootId);
          if (!isMulti) selectionState.set(rootId);
          else selectionState.toggle(rootId);
        });
      }}
      onMouseEnter={(event) => onHover(group, false, event.target, true)}
      onMouseLeave={onUnhover}
      onContextMenu={(event) => {
        // Phase 9b -- see onClick above: stops this group's own
        // resolution from being overwritten by an ancestor's onContextMenu
        // also firing via bubbling.
        event.cancelBubble = true;
        onContextMenu(event, group.id, false);
      }}
    >
      {group.children.map((child) => {
        if (child.type === 'group') {
          groupIdVsParentMap[child.id] = group.id;
          return (
            <RenderGroup
              key={child.id}
              group={child}
              parentGroupId={group.id}
              selectedIds={selectedIds}
              selectedGroupId={selectedGroupId}
              isDragging={isDragging}
              handlers={handlers}
              groupIdVsParentMap={groupIdVsParentMap}
              isolationRootId={isolationRootId}
              onHover={onHover}
              onUnhover={onUnhover}
              onContextMenu={onContextMenu}
              updateSelection={updateSelection}
              renderShape={renderShape}
            />
          );
        }

        groupIdVsParentMap[child.shape.id] = group.id;
        return renderShape(child.shape, group.id);
      })}
    </Group>
  );
});

export default RenderGroup;