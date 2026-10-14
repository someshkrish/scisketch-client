import React, { useState, useRef, useLayoutEffect, useCallback } from 'react';
import {
  AlignLeft,
  Group,
  Layers,
  FlipHorizontal,
  Crop,
  Move,
  Sparkles,
  Lock,
  Unlock,
  MoreVertical,
  ChevronDown,
  Scissors,
  Copy,
  Files,
  Clipboard,
  Trash2,
  ArrowUp,
  ArrowDown,
  ChevronsUp,
  ChevronsDown,
  FlipVertical,
  AlignRight,
  AlignCenter,
  AlignStartVertical,
  AlignEndVertical,
  AlignCenterVertical,
  Palette,
  Star,
  PenTool,
  GripVertical
} from 'lucide-react';
import { CONVERTIBLE_SHAPE_TYPES } from '@/utils';
import { useI18n } from '@/features/i18n';

/**
 * Floating selection toolbar (Phase 6d, audit A4). Notes on fixes made to
 * the menuItems below, kept here rather than scattered inline:
 * - Align dropdown action strings were kebab-case ('align-left') against
 *   handleAction's camelCase branches (Phase 6b) -- every click was a no-op.
 * - isFlipEnabled used to also enable during multiselect, but handleFlip
 *   guards on `!selectedShape`, which is always true when multiselect --
 *   would have been a silent no-op. Now single-selection only, using the
 *   same exclusion list as ShapeContextMenu's isLineType.
 * - Lock is single-object only for now (handleUpdateShape doesn't support a
 *   multi-object update); multiselect lock is Phase 6f's job (audit C7).
 * - AI enhance is omitted -- it's an unimplemented console.warn stub
 *   everywhere else in the app, and this phase's whole point is not shipping
 *   visible dead buttons.
 * - (Phase 6f) Lock read `selectedShape.locked`, but selectedShape is a raw
 *   scene-graph node where it's nested at `.properties.locked` -- always
 *   false, so this button only ever dispatched 'lock', never 'unlock'. There
 *   was no way to unlock an object from the UI. Fixed.
 */
export const FloatingToolbar = ({
  position,
  containerRef,
  manualOffsetRef,
  selectedShape,
  selectedIds,
  onArrange,
  onFlip,
  onCrop,
  onAction,
  onClose,
  avoidRect
}) => {
  const { t } = useI18n();
  const [activeDropdown, setActiveDropdown] = useState(null);
  const rootRef = useRef(null);
  const basePositionRef = useRef({ left: 0, top: 0 });
  const [placement, setPlacement] = useState({ left: -9999, top: -9999, visible: false });
  const [isDraggingGrip, setIsDraggingGrip] = useState(false);

  // BF5 -- position against the real selection rect CanvasArea computes
  // from the Transformer, instead of the old fixed top-center. Centered
  // above the selection, flips below when there's no room above, clamped
  // fully inside the canvas container either way. `basePositionRef` holds
  // this auto-placement (pre manual-offset) so a grip-drag can add a live
  // delta on top of it without re-deriving from `position` mid-drag.
  const [measureTick, setMeasureTick] = useState(0);

  // The toolbar's width changes after first layout (locale bundle loading, a
  // dropdown label swapping), so re-place whenever its own size changes. The same
  // observer watches the docked canvas overlays (Layers, Slides) so opening,
  // collapsing or resizing one re-places the toolbar; a slide-in/out is a transform
  // (no size change), so `transitionend` covers that.
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const bump = () => setMeasureTick((n) => n + 1);
    const observer = new ResizeObserver(bump);
    observer.observe(el);
    document.querySelectorAll('[data-canvas-overlay]').forEach((overlay) => observer.observe(overlay));
    const onTransitionEnd = (e) => { if (e.target?.hasAttribute?.('data-canvas-overlay')) bump(); };
    document.addEventListener('transitionend', onTransitionEnd);
    return () => {
      observer.disconnect();
      document.removeEventListener('transitionend', onTransitionEnd);
    };
  }, [position]);

  // Horizontal range (container coordinates) the toolbar's left edge may take when it sits at `top`.
  // Docked canvas overlays (`data-canvas-overlay`: Layers, Slides) are measured, never assumed: any
  // that currently overlaps the toolbar's vertical band pushes the usable area away from its side.
  // `avoidRect` is the EditorPanel's fixed left dock. If the remaining space is narrower than the
  // toolbar, the bounds fall back to the plain container (the old behaviour: overlap, not clip).
  const getHorizontalBounds = useCallback((top, toolbarRect, containerRect) => {
    const plainMax = containerRect.width - toolbarRect.width - 4;
    let minLeft = 4;
    let maxLeft = plainMax;
    document.querySelectorAll('[data-canvas-overlay]').forEach((overlay) => {
      const r = overlay.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || getComputedStyle(overlay).opacity === '0') return;
      const oLeft = r.left - containerRect.left;
      const oRight = r.right - containerRect.left;
      const oTop = r.top - containerRect.top;
      const oBottom = r.bottom - containerRect.top;
      if (oRight <= 0 || oLeft >= containerRect.width) return; // slid off / not over the canvas
      if (oBottom <= top || oTop >= top + toolbarRect.height) return; // vertically clear of the toolbar
      if (oLeft + (oRight - oLeft) / 2 > containerRect.width / 2) maxLeft = Math.min(maxLeft, oLeft - toolbarRect.width - 8);
      else minLeft = Math.max(minLeft, oRight + 8);
    });
    if (avoidRect) minLeft = Math.max(minLeft, avoidRect.right + 12);
    if (minLeft > maxLeft) return { minLeft: 4, maxLeft: Math.max(4, plainMax) }; // not enough room: plain clamp
    return { minLeft, maxLeft };
  }, [avoidRect]);

  // Final clamp keeps the toolbar fully inside the canvas container *after* the
  // manual grip offset is added, so a stale offset (selection moved, window
  // shrunk, toolbar widened) can never push it off-screen.
  const clampToContainer = useCallback((left, top, toolbarRect, containerRect) => {
    const clampedTop = Math.max(4, Math.min(top, containerRect.height - toolbarRect.height - 4));
    const { minLeft, maxLeft } = getHorizontalBounds(clampedTop, toolbarRect, containerRect);
    return { left: Math.max(minLeft, Math.min(left, maxLeft)), top: clampedTop };
  }, [getHorizontalBounds]);

  useLayoutEffect(() => {
    if (!position || !rootRef.current || !containerRef?.current) {
      setPlacement((p) => (p.visible ? { ...p, visible: false } : p));
      return;
    }
    const toolbarRect = rootRef.current.getBoundingClientRect();
    const containerRect = containerRef.current.getBoundingClientRect();

    let left = position.x + position.width / 2 - toolbarRect.width / 2;
    let top = position.y - toolbarRect.height - 10;
    if (top < 4) top = position.y + position.height + 10;

    // The EditorPanel (left dock, avoidRect) and the right-docked overlays (Layers, Slides) sit on top of
    // the canvas container, so a shape near them would otherwise put the toolbar directly under them.
    // getHorizontalBounds measures them for the toolbar's actual vertical band and falls back to the plain
    // container clamp when there is no room (rather than an inverted min/max range).
    top = Math.max(4, Math.min(top, containerRect.height - toolbarRect.height - 4));
    const { minLeft, maxLeft } = getHorizontalBounds(top, toolbarRect, containerRect);
    left = Math.max(minLeft, Math.min(left, maxLeft));

    basePositionRef.current = { left, top };

    const offset = manualOffsetRef?.current;
    const next = clampToContainer(left + (offset?.dx || 0), top + (offset?.dy || 0), toolbarRect, containerRect);
    setPlacement((p) => (p.visible && p.left === next.left && p.top === next.top ? p : { ...next, visible: true }));
  }, [position, containerRef, manualOffsetRef, measureTick, clampToContainer, getHorizontalBounds]);

  // Grip drag: once used, the toolbar keeps this offset (in manualOffsetRef,
  // owned by CanvasArea so it survives this component unmounting on
  // deselect) instead of re-anchoring to the selection on every change --
  // an auto-positioned toolbar that snaps back the moment you re-select
  // would defeat the point of letting the user move it.
  const handleGripPointerDown = useCallback((event) => {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startY = event.clientY;
    const startOffset = manualOffsetRef?.current || { dx: 0, dy: 0 };
    setIsDraggingGrip(true);

    const onPointerMove = (moveEvent) => {
      let dx = startOffset.dx + (moveEvent.clientX - startX);
      let dy = startOffset.dy + (moveEvent.clientY - startY);
      const toolbarRect = rootRef.current?.getBoundingClientRect();
      const containerRect = containerRef?.current?.getBoundingClientRect();
      let { left, top } = { left: basePositionRef.current.left + dx, top: basePositionRef.current.top + dy };
      if (toolbarRect && containerRect) {
        ({ left, top } = clampToContainer(left, top, toolbarRect, containerRect));
        // Store the clamped offset so dragging past an edge doesn't build up hidden slack.
        dx = left - basePositionRef.current.left;
        dy = top - basePositionRef.current.top;
      }
      if (manualOffsetRef) manualOffsetRef.current = { dx, dy };
      setPlacement((p) => ({ ...p, left, top }));
    };
    const onPointerUp = () => {
      setIsDraggingGrip(false);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  }, [manualOffsetRef, containerRef, clampToContainer]);

  if (!position) return null;

  const isMultiselect = selectedIds && selectedIds.length > 1;
  const isFlipEnabled = selectedShape && !['text', 'circle', 'line', 'arrow', 'freehand', 'pencil', 'connector', 'polyline'].includes(selectedShape.type);
  const isGroup = selectedShape?.type === 'group';
  const canGroup = isMultiselect;

  const toggleDropdown = (id) => {
    setActiveDropdown(activeDropdown === id ? null : id);
  };

  const menuItems = [
    {
      id: 'align',
      icon: AlignLeft,
      label: t('sketch.floatingToolbar.align'),
      hasDropdown: true,
      dropdown: [
        { id: 'align-left', icon: AlignLeft, label: t('sketch.floatingToolbar.alignLeft'), action: () => onAction('alignLeft') },
        { id: 'align-center', icon: AlignCenter, label: t('sketch.floatingToolbar.alignCenter'), action: () => onAction('alignCenter') },
        { id: 'align-right', icon: AlignRight, label: t('sketch.floatingToolbar.alignRight'), action: () => onAction('alignRight') },
        { id: 'align-top', icon: AlignStartVertical, label: t('sketch.floatingToolbar.alignTop'), action: () => onAction('alignTop') },
        { id: 'align-middle', icon: AlignCenterVertical, label: t('sketch.floatingToolbar.alignMiddle'), action: () => onAction('alignMiddle') },
        { id: 'align-bottom', icon: AlignEndVertical, label: t('sketch.floatingToolbar.alignBottom'), action: () => onAction('alignBottom') }
      ]
    },
    {
      id: 'group',
      icon: Group,
      label: isGroup ? t('sketch.floatingToolbar.ungroup') : t('sketch.floatingToolbar.group'),
      disabled: !isGroup && !canGroup,
      action: () => isGroup ? onAction('ungroup') : onAction('group')
    },
    {
      id: 'arrange',
      icon: Layers,
      label: t('sketch.floatingToolbar.arrange'),
      hasDropdown: true,
      dropdown: [
        { id: 'bring-front', icon: ChevronsUp, label: t('editPanel.sharedHeader.bringToFront'), action: () => onArrange('front') },
        { id: 'bring-forward', icon: ArrowUp, label: t('editPanel.sharedHeader.bringForward'), action: () => onArrange('forward') },
        { id: 'send-backward', icon: ArrowDown, label: t('editPanel.sharedHeader.sendBackward'), action: () => onArrange('backward') },
        { id: 'send-back', icon: ChevronsDown, label: t('editPanel.sharedHeader.sendToBack'), action: () => onArrange('back') }
      ]
    },
    isFlipEnabled && {
      id: 'flip',
      icon: FlipHorizontal,
      label: t('sketch.floatingToolbar.flip'),
      hasDropdown: true,
      dropdown: [
        { id: 'flip-h', icon: FlipHorizontal, label: t('editPanel.sharedHeader.flipHorizontal'), action: () => onFlip('horizontal') },
        { id: 'flip-v', icon: FlipVertical, label: t('editPanel.sharedHeader.flipVertical'), action: () => onFlip('vertical') }
      ]
    },
    {
      id: 'transform',
      icon: Move,
      label: t('sketch.transformPanel.title'),
      action: (e) => onAction('transform', e)
    },
    !isMultiselect && {
      id: 'lock',
      icon: selectedShape?.properties?.locked ? Lock : Unlock,
      label: selectedShape?.properties?.locked ? t('editPanel.sharedHeader.unlock') : t('editPanel.sharedHeader.lockAction'),
      action: () => onAction(selectedShape?.properties?.locked ? 'unlock' : 'lock')
    },
    {
      id: 'more',
      icon: MoreVertical,
      label: '', // More has no label usually, just an icon
      hasDropdown: true,
      hideLabel: true,
      dropdown: [
        { id: 'favorite', icon: Star, label: t('sketch.floatingToolbar.favorite'), action: () => onAction('favorite') },
        // The EditorPanel only ever renders for a single shape (CanvasArea's
        // `editorShape` is null for a multi-selection), but opening it still
        // shifted the stage across to make room -- so on 2+ objects this left
        // a blank gutter where the panel should have been. Same guard the
        // Convert to Path entry below already uses.
        !isMultiselect && { id: 'edit', icon: Palette, label: t('sketch.floatingToolbar.editPanel'), action: () => onAction('editPanel') },
        !isMultiselect && selectedShape && CONVERTIBLE_SHAPE_TYPES.has(selectedShape.type) &&
          { id: 'convertToPath', icon: PenTool, label: t('sketch.floatingToolbar.convertToPath'), action: () => onAction('convertToPath') },
        { id: 'cut', icon: Scissors, label: t('sketch.floatingToolbar.cut'), action: () => onAction('cut') },
        // 'copyObject', not 'copy' -- ShapeContextMenu's "Copy style" button already dispatches onAction('copy') for a different feature
        { id: 'copy', icon: Copy, label: t('sketch.floatingToolbar.copy'), action: () => onAction('copyObject') },
        { id: 'duplicate', icon: Files, label: t('common.duplicate'), action: () => onAction('duplicate') },
        { id: 'paste', icon: Clipboard, label: t('sketch.floatingToolbar.paste'), action: () => onAction('paste') },
        { id: 'delete', icon: Trash2, label: t('common.delete'), action: () => onAction('delete'), danger: true }
      ].filter(Boolean)
    }
  ].filter(Boolean);

  return (
    <div
      ref={rootRef}
      className={`absolute z-40 ${isDraggingGrip ? '' : 'transition-all duration-200 ease-out'}`}
      style={{ left: placement.left, top: placement.top, visibility: placement.visible ? 'visible' : 'hidden' }}
      onClick={(e) => e.stopPropagation()} // Prevent canvas from deselecting
    >
      <div className="flex items-center bg-white rounded-lg shadow-md border border-gray-200 p-1">
        <div
          className="flex items-center justify-center w-5 h-6 shrink-0 text-gray-300 hover:text-gray-500 cursor-grab active:cursor-grabbing"
          title={t('sketch.floatingToolbar.dragToReposition')}
          onPointerDown={handleGripPointerDown}
        >
          <GripVertical size={14} />
        </div>
        <div className="w-[1px] h-5 bg-gray-200 mx-1" />
        {menuItems.map((item, index) => {
          const Icon = item.icon;
          return (
            <div key={item.id} className="relative flex items-center">
              {index !== 0 && !item.hideLabel && <div className="w-[1px] h-5 bg-gray-200 mx-1" />}
              <button
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-sm font-medium transition-colors
                  ${item.disabled ? 'text-gray-400 cursor-not-allowed' : 'text-gray-700 hover:bg-gray-100'}`}
                onClick={(e) => {
                  if (item.disabled) return;
                  if (item.hasDropdown) {
                    toggleDropdown(item.id);
                  } else if (item.action) {
                    item.action(e);
                    setActiveDropdown(null);
                  }
                }}
              >
                <Icon size={16} className={item.id === 'ai' ? 'text-indigo-500' : ''} />
                {!item.hideLabel && <span>{item.label}</span>}
                {item.hasDropdown && <ChevronDown size={14} className="text-gray-400" />}
              </button>

              {/* Dropdown Menu */}
              {item.hasDropdown && activeDropdown === item.id && (
                <div className="absolute top-full right-0 mt-2 bg-white rounded-lg shadow-xl border border-gray-200 py-1 min-w-[160px] z-50">
                  {item.dropdown.map((subItem) => {
                    const SubIcon = subItem.icon;
                    return (
                      <button
                        key={subItem.id}
                        className={`w-full px-3 py-2 text-left text-sm hover:bg-gray-100 transition-colors flex items-center gap-3
                          ${subItem.danger ? 'text-red-600 hover:bg-red-50' : 'text-gray-700'}`}
                        onClick={() => {
                          if (subItem.action) {
                            subItem.action();
                            setActiveDropdown(null);
                          }
                        }}
                      >
                        {SubIcon && <SubIcon size={16} />}
                        <span>{subItem.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default FloatingToolbar;
