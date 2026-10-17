import { useState, useMemo, useCallback } from 'react';
import {
  Layers, ChevronUp, ChevronDown, ChevronRight,
  Eye, EyeOff, Lock, Unlock, ArrowUp, ArrowDown,
} from 'lucide-react';
import { tw } from '@/theme/colors';
import { nameForNode } from '@/utils/SceneGraphUtils';
import { useI18n } from '@/features/i18n';

// Phase 9a -- a persistent right-side dock over the active slide's scene
// graph tree, walked from root.children down. Front-most (last-drawn, i.e.
// last in a parent's children array) renders at the TOP of each level's
// list, the standard layers-panel convention -- reorder buttons move a row
// toward the array end (front, up in the list) or start (back, down).

function LayerRow({
  node, depth, index, siblingCount, isSelected, isCollapsed, sceneGraph,
  onToggleCollapse, onSelect, onToggleVisible, onToggleLocked, onRename, onReorder, editingMasterInstanceId,
}) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const isGroup = node.type === 'group';
  const visible = node.properties?.visible !== false;
  const locked = !!node.properties?.locked;
  // SC2c -- an instance child's lock is structural (BF2): only Edit master on its own instance may change it, and
  // the click is refused upstream (isEditBlockedByLock), so show the icon as disabled instead of a dead button.
  const lockStructural = !!node.properties?.symbolChildOf && node.properties.symbolChildOf !== editingMasterInstanceId;

  const startEditing = () => { setDraft(nameForNode(node, sceneGraph, t)); setEditing(true); };
  const commitEditing = () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed) onRename(node.id, trimmed);
  };

  return (
    <div
      className={`flex items-center gap-1 pr-1.5 h-7 rounded-md cursor-pointer group/row
                 ${isSelected ? tw.bgSecondary : 'hover:bg-gray-100'}`}
      style={{ paddingLeft: 6 + depth * 14 }}
      onClick={(e) => {
        if (editing) return;
        const isMulti = e.shiftKey || e.ctrlKey || e.metaKey;
        onSelect(node.id, isMulti);
      }}
    >
      {isGroup ? (
        <button
          className="p-0.5 text-gray-400 hover:text-gray-700 shrink-0"
          onClick={(e) => { e.stopPropagation(); onToggleCollapse(node.id); }}
        >
          {isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
        </button>
      ) : (
        <span className="w-[16px] shrink-0" />
      )}

      {editing ? (
        <input
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitEditing}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitEditing();
            if (e.key === 'Escape') setEditing(false);
          }}
          onClick={(e) => e.stopPropagation()}
          className="flex-1 min-w-0 text-xs px-1 py-0.5 border border-gray-300 rounded"
        />
      ) : (
        <span
          className={`flex-1 min-w-0 truncate text-xs ${isSelected ? `${tw.textSlideActive} font-medium` : 'text-gray-700'} ${!visible ? 'opacity-40' : ''}`}
          onDoubleClick={(e) => { e.stopPropagation(); startEditing(); }}
          title={nameForNode(node, sceneGraph, t)}
        >
          {nameForNode(node, sceneGraph, t)}
        </span>
      )}

      <div className="hidden group-hover/row:flex items-center gap-0.5 shrink-0">
        <button
          className="p-0.5 text-gray-400 hover:text-gray-700 disabled:opacity-20 disabled:hover:text-gray-400"
          disabled={index === siblingCount - 1}
          title={t('sketch.layersPanel.moveUp')}
          onClick={(e) => { e.stopPropagation(); onReorder(node.id, 'forward'); }}
        >
          <ArrowUp size={11} />
        </button>
        <button
          className="p-0.5 text-gray-400 hover:text-gray-700 disabled:opacity-20 disabled:hover:text-gray-400"
          disabled={index === 0}
          title={t('sketch.layersPanel.moveDown')}
          onClick={(e) => { e.stopPropagation(); onReorder(node.id, 'backward'); }}
        >
          <ArrowDown size={11} />
        </button>
      </div>

      <button
        className={lockStructural
          ? 'p-0.5 shrink-0 text-gray-300 cursor-not-allowed'
          : `p-0.5 shrink-0 ${locked ? 'text-gray-600' : 'text-gray-300 hover:text-gray-600 hidden group-hover/row:block'}`}
        title={lockStructural
          ? t('sketch.layersPanel.lockedByInstance')
          : (locked ? t('editPanel.sharedHeader.unlock') : t('editPanel.sharedHeader.lockAction'))}
        aria-disabled={lockStructural || undefined}
        onClick={(e) => { e.stopPropagation(); if (lockStructural) return; onToggleLocked(node.id, !locked); }}
      >
        {locked ? <Lock size={12} /> : <Unlock size={12} />}
      </button>
      <button
        className={`p-0.5 shrink-0 ${!visible ? 'text-gray-600' : 'text-gray-300 hover:text-gray-600 hidden group-hover/row:block'}`}
        title={visible ? t('poster.sideBar.hide') : t('poster.sideBar.show')}
        onClick={(e) => { e.stopPropagation(); onToggleVisible(node.id, !visible); }}
      >
        {visible ? <Eye size={12} /> : <EyeOff size={12} />}
      </button>
    </div>
  );
}

function LayerTree({ sceneGraph, nodeIds, depth, ...rowProps }) {
  // Front-most (last in the children array) first -- standard layers-panel order.
  const ordered = [...nodeIds].reverse();
  return ordered.map((id, displayIndex) => {
    const node = sceneGraph.nodes[id];
    if (!node) return null;
    const realIndex = nodeIds.length - 1 - displayIndex;
    const isGroup = node.type === 'group';
    const collapsed = rowProps.collapsedIds.has(id);
    return (
      <div key={id}>
        <LayerRow
          node={node}
          depth={depth}
          index={realIndex}
          siblingCount={nodeIds.length}
          isSelected={rowProps.selectedIds.includes(id)}
          isCollapsed={collapsed}
          sceneGraph={sceneGraph}
          onToggleCollapse={rowProps.onToggleCollapse}
          onSelect={rowProps.onSelect}
          onToggleVisible={rowProps.onToggleVisible}
          onToggleLocked={rowProps.onToggleLocked}
          onRename={rowProps.onRename}
          onReorder={rowProps.onReorder}
          editingMasterInstanceId={rowProps.editingMasterInstanceId}
        />
        {isGroup && !collapsed && (node.children || []).length > 0 && (
          <LayerTree sceneGraph={sceneGraph} nodeIds={node.children} depth={depth + 1} {...rowProps} />
        )}
      </div>
    );
  });
}

export default function LayersPanel({ sceneGraph, selectedIds, updateSelection, onUpdateNodeProperties, onReorder, showRuler, editingMasterInstanceId }) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(true);
  const [collapsedIds, setCollapsedIds] = useState(() => new Set());

  const rootChildren = sceneGraph?.nodes?.[sceneGraph.root]?.children || [];

  const onToggleCollapse = useCallback((id) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  // BF2 (D2) -- a materialized instance child (`properties.symbolChildOf`)
  // doesn't get selected directly outside an Edit-master session on that
  // exact instance; the click resolves to the instance instead, matching
  // what a canvas click on the same child already does today via
  // Selection.set()'s group-climb (the Layers panel's own setDirect() is
  // what let it diverge -- see handoff.md's BF2 spec for why that's the
  // whole story behind this item). Rows for instance children stay
  // visible in the tree; only what a click *selects* changes.
  const onSelect = useCallback((id, isMulti) => {
    const node = sceneGraph?.nodes?.[id];
    const symbolChildOf = node?.properties?.symbolChildOf;
    const resolvedId = (symbolChildOf && symbolChildOf !== editingMasterInstanceId) ? symbolChildOf : id;
    updateSelection((sel) => (isMulti ? sel.toggle(resolvedId) : sel.setDirect(resolvedId)), { direct: !isMulti });
  }, [updateSelection, sceneGraph, editingMasterInstanceId]);

  const onToggleVisible = useCallback((id, nextVisible) => {
    onUpdateNodeProperties(id, { visible: nextVisible });
  }, [onUpdateNodeProperties]);

  const onToggleLocked = useCallback((id, nextLocked) => {
    onUpdateNodeProperties(id, { locked: nextLocked });
  }, [onUpdateNodeProperties]);

  const onRename = useCallback((id, name) => {
    onUpdateNodeProperties(id, { name });
  }, [onUpdateNodeProperties]);

  const rowProps = useMemo(() => ({
    selectedIds, collapsedIds, onToggleCollapse, onSelect, onToggleVisible, onToggleLocked, onRename, onReorder, editingMasterInstanceId,
  }), [selectedIds, collapsedIds, onToggleCollapse, onSelect, onToggleVisible, onToggleLocked, onRename, onReorder, editingMasterInstanceId]);

  if (!sceneGraph) return null;

  return (
    <div
      data-canvas-overlay=""
      className={`fixed right-0 bottom-20 w-64 bg-white/60 backdrop-blur-2xl
                 border-y border-l border-gray-200/50
                 rounded-l-2xl shadow-[-8px_4px_30px_rgba(0,0,0,0.04)]
                 z-40 overflow-hidden flex flex-col`}
      style={{ maxHeight: showRuler ? '55vh' : '60vh' }}
    >
      <div className="flex items-center justify-between px-3 h-9 select-none border-b border-gray-200/60 shrink-0">
        <div className="flex items-center gap-1.5 text-sm text-gray-800">
          <Layers size={14} />
          <span>{t('sketch.layersPanel.title')}</span>
        </div>
        <button
          className="p-1 rounded-md text-gray-600 hover:bg-gray-100"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        </button>
      </div>

      {expanded && (
        <div className="overflow-y-auto py-1 px-1">
          {rootChildren.length === 0 ? (
            <div className="px-3 py-4 text-xs text-gray-400 text-center">{t('sketch.layersPanel.empty')}</div>
          ) : (
            <LayerTree sceneGraph={sceneGraph} nodeIds={rootChildren} depth={0} {...rowProps} />
          )}
        </div>
      )}
    </div>
  );
}
