import React, { useState } from 'react';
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
  Star
} from 'lucide-react';

export const FloatingToolbar = ({
  position,
  selectedShape,
  selectedIds,
  onArrange,
  onFlip,
  onCrop,
  onAction,
  onClose
}) => {
  const [activeDropdown, setActiveDropdown] = useState(null);

  if (!position) return null;

  const isMultiselect = selectedIds && selectedIds.length > 1;
  // handleFlip (CanvasArea.jsx) guards on `if (!selectedShape) return` and
  // selectedShape is always null when multiselect -- so a Flip button shown
  // as "enabled" during multiselect would be a silent no-op on click, the
  // exact dead-button defect this phase exists to remove. Originally this
  // read `isMultiselect || (...)`, which got that backwards. Exclusion list
  // unified with ShapeContextMenu.jsx's (isLineType) rather than kept as its
  // own shorter, inconsistent list.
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
      // Action strings must match handleAction's branch names exactly
      // (CanvasArea.jsx, Phase 6b) -- these were originally kebab-case
      // ('align-left') and matched nothing, so every Align click here was a
      // silent no-op. Fixed to the camelCase convention ShapeToolbar.jsx and
      // handleAction both already use.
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
      action: () => onAction('transform')
    },
    // AI enhance is a console.warn stub everywhere else in the app (audit
    // C2/handleAction's unimplemented-actions list) -- omit rather than ship
    // a visible dead button, per this phase's own rule against reintroducing
    // exactly that defect.
    !isMultiselect && {
      // Lock is single-object only for now -- handleUpdateShape guards on
      // selectedShape and doesn't support a multi-object update yet (see
      // Phase 6c's scoping of the same limitation in ShapeContextMenu; the
      // action string this used to dispatch for multiselect, 'lockSelected',
      // doesn't exist in handleAction at all). Extending lock to multi-select
      // is Phase 6f's job (audit C7), not this one's.
      id: 'lock',
      icon: selectedShape?.locked ? Lock : Unlock,
      label: 'Lock',
      action: () => onAction(selectedShape?.locked ? 'unlock' : 'lock')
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
        { id: 'cut', icon: Scissors, label: 'Cut', action: () => onAction('cut') },
        { id: 'copy', icon: Copy, label: 'Copy', action: () => onAction('copy') },
        { id: 'duplicate', icon: Files, label: 'Duplicate', action: () => onAction('duplicate') },
        { id: 'paste', icon: Clipboard, label: 'Paste', action: () => onAction('paste') },
        { id: 'delete', icon: Trash2, label: 'Delete', action: () => onAction('delete'), danger: true }
      ]
    }
  ].filter(Boolean);

  return (
    <div
      className="absolute z-40 top-15 left-1/2 -translate-x-1/2 transition-all duration-200 ease-out"
      onClick={(e) => e.stopPropagation()} // Prevent canvas from deselecting
    >
      <div className="flex items-center bg-white rounded-lg shadow-md border border-gray-200 p-1">
        {menuItems.map((item, index) => {
          const Icon = item.icon;
          return (
            <div key={item.id} className="relative flex items-center">
              {index !== 0 && !item.hideLabel && <div className="w-[1px] h-5 bg-gray-200 mx-1" />}
              <button
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-sm font-medium transition-colors
                  ${item.disabled ? 'text-gray-400 cursor-not-allowed' : 'text-gray-700 hover:bg-gray-100'}`}
                onClick={() => {
                  if (item.disabled) return;
                  if (item.hasDropdown) {
                    toggleDropdown(item.id);
                  } else if (item.action) {
                    item.action();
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
