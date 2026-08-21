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

    const maxLeft = containerRect.width - toolbarRect.width - 4;
    // The EditorPanel docks at a fixed left-side rect for as long as it's
    // open (it does not track the selected shape). The toolbar's own
    // auto-placement above only clamps to the container, so a shape
    // anywhere near the panel's horizontal band still puts the two directly
    // on top of each other. Push the toolbar clear of the panel when there's
    // room; if there isn't (very narrow viewport), fall back to the plain
    // container clamp rather than producing an inverted min/max range.
    let minLeft = 4;
    if (avoidRect) {
      const clearOfPanel = avoidRect.right + 12;
      if (clearOfPanel <= maxLeft) minLeft = clearOfPanel;
    }

    left = Math.max(minLeft, Math.min(left, maxLeft));
    top = Math.max(4, Math.min(top, containerRect.height - toolbarRect.height - 4));

    basePositionRef.current = { left, top };

    const offset = manualOffsetRef?.current;
    setPlacement({ left: left + (offset?.dx || 0), top: top + (offset?.dy || 0), visible: true });
  }, [position, containerRef, manualOffsetRef, avoidRect]);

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
      const dx = startOffset.dx + (moveEvent.clientX - startX);
      const dy = startOffset.dy + (moveEvent.clientY - startY);
      if (manualOffsetRef) manualOffsetRef.current = { dx, dy };
      setPlacement((p) => ({ ...p, left: basePositionRef.current.left + dx, top: basePositionRef.current.top + dy }));
    };
    const onPointerUp = () => {
      setIsDraggingGrip(false);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  }, [manualOffsetRef]);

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
      label: 'Align',
      hasDropdown: true,
      dropdown: [
        { id: 'align-left', icon: AlignLeft, label: 'Align Left', action: () => onAction('alignLeft') },
        { id: 'align-center', icon: AlignCenter, label: 'Align Center', action: () => onAction('alignCenter') },
        { id: 'align-right', icon: AlignRight, label: 'Align Right', action: () => onAction('alignRight') },
        { id: 'align-top', icon: AlignStartVertical, label: 'Align Top', action: () => onAction('alignTop') },
        { id: 'align-middle', icon: AlignCenterVertical, label: 'Align Middle', action: () => onAction('alignMiddle') },
        { id: 'align-bottom', icon: AlignEndVertical, label: 'Align Bottom', action: () => onAction('alignBottom') }
      ]
    },
    {
      id: 'group',
      icon: Group,
      label: isGroup ? 'Ungroup' : 'Group',
      disabled: !isGroup && !canGroup,
      action: () => isGroup ? onAction('ungroup') : onAction('group')
    },
    {
      id: 'arrange',
      icon: Layers,
      label: 'Arrange',
      hasDropdown: true,
      dropdown: [
        { id: 'bring-front', icon: ChevronsUp, label: 'Bring to Front', action: () => onArrange('front') },
        { id: 'bring-forward', icon: ArrowUp, label: 'Bring Forward', action: () => onArrange('forward') },
        { id: 'send-backward', icon: ArrowDown, label: 'Send Backward', action: () => onArrange('backward') },
        { id: 'send-back', icon: ChevronsDown, label: 'Send to Back', action: () => onArrange('back') }
      ]
    },
    isFlipEnabled && {
      id: 'flip',
      icon: FlipHorizontal,
      label: 'Flip',
      hasDropdown: true,
      dropdown: [
        { id: 'flip-h', icon: FlipHorizontal, label: 'Flip Horizontal', action: () => onFlip('horizontal') },
        { id: 'flip-v', icon: FlipVertical, label: 'Flip Vertical', action: () => onFlip('vertical') }
      ]
    },
    {
      id: 'transform',
      icon: Move,
      label: 'Transform',
      action: (e) => onAction('transform', e)
    },
    !isMultiselect && {
      id: 'lock',
      icon: selectedShape?.properties?.locked ? Lock : Unlock,
      label: selectedShape?.properties?.locked ? 'Unlock' : 'Lock',
      action: () => onAction(selectedShape?.properties?.locked ? 'unlock' : 'lock')
    },
    {
      id: 'more',
      icon: MoreVertical,
      label: '', // More has no label usually, just an icon
      hasDropdown: true,
      hideLabel: true,
      dropdown: [
        { id: 'favorite', icon: Star, label: 'Favorite', action: () => onAction('favorite') },
        { id: 'edit', icon: Palette, label: 'Edit Panel', action: () => onAction('editPanel') },
        !isMultiselect && selectedShape && CONVERTIBLE_SHAPE_TYPES.has(selectedShape.type) &&
          { id: 'convertToPath', icon: PenTool, label: 'Convert to Path', action: () => onAction('convertToPath') },
        { id: 'cut', icon: Scissors, label: 'Cut', action: () => onAction('cut') },
        // 'copyObject', not 'copy' -- ShapeContextMenu's "Copy style" button already dispatches onAction('copy') for a different feature
        { id: 'copy', icon: Copy, label: 'Copy', action: () => onAction('copyObject') },
        { id: 'duplicate', icon: Files, label: 'Duplicate', action: () => onAction('duplicate') },
        { id: 'paste', icon: Clipboard, label: 'Paste', action: () => onAction('paste') },
        { id: 'delete', icon: Trash2, label: 'Delete', action: () => onAction('delete'), danger: true }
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
          title="Drag to reposition"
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
