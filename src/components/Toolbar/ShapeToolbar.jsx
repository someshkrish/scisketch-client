import React, { useState } from 'react';
import {
  Palette,
  Layers,
  Move,
  FlipHorizontal,
  FlipVertical,
  Crop,
  Lock,
  Unlock,
  MoreHorizontal,
  ChevronRight,
  Star,
  Scissors,
  Copy,
  Files,
  Clipboard,
  Trash2,
  ArrowUp,
  ArrowDown,
  ChevronsUp,
  ChevronsDown,
  Sparkles,
  Eye,
  X,
  RotateCcw,
  BoxSelect,
  MousePointer2
} from 'lucide-react';
import { shapes } from '../../theme/colors';

export const ShapeContextMenu = ({
  position,
  onClose,
  selectedShape,
  onUpdateShape,
  onArrange,
  onFlip,
  onCrop,
  onAction
}) => {
  const [activeSubmenu, setActiveSubmenu] = useState(null);
  const [adjustedPosition, setAdjustedPosition] = useState(null);
  const [submenuFlipLeft, setSubmenuFlipLeft] = useState(false);
  const [submenuFlipUp, setSubmenuFlipUp] = useState({});
  const menuRef = React.useRef(null);
  const submenuRefs = React.useRef({});
  const isFlipEnabled = !['text', 'circle', 'line', 'arrow', 'freehand', 'pencil', 'connector', 'polyline'].includes(selectedShape.type);
  const isCropEnabled = ['image', 'img', 'sprite'].includes(selectedShape.type);
  const isLineType = ['line', 'arrow', 'freehand', 'pencil', 'connector', 'polyline'].includes(selectedShape.type);

  // Adjust menu position to stay within viewport
  React.useLayoutEffect(() => {
    if (!menuRef.current || !position) return;

    const menu = menuRef.current;
    const rect = menu.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    let newX = position.x;
    let newY = position.y;
    let flipLeft = false;

    // Flip horizontally if menu goes off right edge
    if (position.x + rect.width > viewportWidth - 10) {
      newX = Math.max(10, position.x - rect.width);
      flipLeft = true;
    }

    // Flip vertically if menu goes off bottom edge
    if (position.y + rect.height > viewportHeight - 10) {
      newY = Math.max(10, viewportHeight - rect.height - 10);
    }

    setSubmenuFlipLeft(flipLeft);
    setAdjustedPosition({ x: newX, y: newY });
  }, [position]);

  // Measure each submenu for vertical flip when it opens
  React.useLayoutEffect(() => {
    if (!activeSubmenu) return;
    const el = submenuRefs.current[activeSubmenu];
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    if (rect.bottom > viewportHeight - 10) {
      setSubmenuFlipUp(prev => ({ ...prev, [activeSubmenu]: true }));
    } else {
      setSubmenuFlipUp(prev => ({ ...prev, [activeSubmenu]: false }));
    }
  }, [activeSubmenu]);

  if (!position) return null;

  // Use adjusted position if available, otherwise use original
  const menuPos = adjustedPosition || position;

  const menuItems = [
    {
      id: 'edit',
      icon: Palette,
      label: 'Edit Panel',
      color: 'text-purple-500',
      action: () => {
        onAction('editPanel');
      }
    },
    {
      id: 'arrange',
      icon: Layers,
      label: 'Arrange',
      color: 'text-indigo-500',
      hasSubmenu: true,
      submenu: [
        { id: 'bring-front', icon: ChevronsUp, label: 'Bring to Front', action: () => onArrange('front') },
        { id: 'bring-forward', icon: ArrowUp, label: 'Bring Forward', action: () => onArrange('forward') },
        { id: 'send-backward', icon: ArrowDown, label: 'Send Backward', action: () => onArrange('backward') },
        { id: 'send-back', icon: ChevronsDown, label: 'Send to Back', action: () => onArrange('back') }
      ]
    },
    {
      id: 'transform',
      icon: Move,
      label: 'Transform',
      color: 'text-blue-500',
      action: () => onAction('transform')
    },
    !isLineType && {
      id: 'ai',
      icon: Sparkles,
      label: 'AI',
      color: 'text-teal-500',
      action: () => onAction('ai')
    },
    isFlipEnabled && {
      id: 'flip',
      icon: FlipHorizontal,
      label: 'Flip',
      color: 'text-pink-500',
      hasSubmenu: true,
      submenu: [
        { id: 'flip-h', icon: FlipHorizontal, label: 'Flip Horizontal', action: () => onFlip('horizontal') },
        { id: 'flip-v', icon: FlipVertical, label: 'Flip Vertical', action: () => onFlip('vertical') }
      ]
    },
    isCropEnabled && {
      id: 'crop',
      icon: Crop,
      label: 'Crop',
      color: 'text-orange-500',
      action: () => onCrop('shape')
    },
    {
      id: 'lock',
      icon: selectedShape?.locked ? Lock : Unlock,
      label: 'Lock',
      color: 'text-yellow-600',
      hasSubmenu: true,
      submenu: [
        { id: 'lock', label: 'Lock', action: () => onAction('lock') },
        { id: 'unlock', label: 'Unlock', action: () => onAction('unlock') },
        { id: 'lock-all', label: 'Lock All', action: () => onAction('lockAll') },
        { id: 'unlock-all', label: 'Unlock All', action: () => onAction('unlockAll') },
        { id: 'lock-others', label: 'Lock Others', action: () => onAction('lockOthers') }
      ]
    },
    {
      id: 'more',
      icon: MoreHorizontal,
      label: 'More',
      color: 'text-gray-500',
      hasSubmenu: true,
      submenu: [
        { id: 'select-all', icon: BoxSelect, label: 'Select All', color: 'text-purple-500', action: () => onAction('selectAll') },
        { id: 'select-same', icon: MousePointer2, label: 'Select Same Type', color: 'text-purple-400', action: () => onAction('selectSameType') },
        { id: 'favorite', icon: Star, label: 'Favorite', color: 'text-yellow-400', action: () => onAction('favorite') },
        { id: 'cut', icon: Scissors, label: 'Cut', color: 'text-blue-400', action: () => onAction('cut') },
        { id: 'copy', icon: Copy, label: 'Copy', color: 'text-blue-500', action: () => onAction('copy') },
        { id: 'duplicate', icon: Files, label: 'Duplicate', color: 'text-indigo-400', action: () => onAction('duplicate') },
        { id: 'paste', icon: Clipboard, label: 'Paste', color: 'text-green-500', action: () => onAction('paste') },
        { id: 'delete', icon: Trash2, label: 'Delete', action: () => onAction('delete'), danger: true }
      ]
    }
  ];

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40"
        onClick={onClose}
      />

      {/* Main Menu */}
      <div
        ref={menuRef}
        className="fixed bg-white rounded-lg shadow-2xl border border-gray-200 py-1 min-w-[200px] z-50"
        style={{
          left: menuPos.x,
          top: menuPos.y,
        }}
      >
        {menuItems.filter(Boolean).map((item) => {
          const Icon = item.icon;
          const flipUp = submenuFlipUp[item.id];
          return (
            <div key={item.id} className="relative">
              <button
                className={`w-full px-3 py-2 text-left text-sm hover:bg-gray-100 transition-colors flex items-center gap-3 ${item.danger ? 'text-red-600 hover:bg-red-50' : 'text-gray-700'
                  }`}
                onClick={() => {
                  if (item.hasSubmenu) {
                    setActiveSubmenu(activeSubmenu === item.id ? null : item.id);
                  } else if (item.action) {
                    item.action();
                    onClose();
                  }
                }}
                onMouseEnter={() => {
                  if (item.hasSubmenu) {
                    setActiveSubmenu(item.id);
                  }
                }}
              >
                <Icon size={16} className={item.color || (item.danger ? "" : "text-gray-500")} />
                <span className="flex-1">{item.label}</span>
                {item.hasSubmenu && <ChevronRight size={14} className="text-gray-400" />}
              </button>

              {/* Submenu */}
              {item.hasSubmenu && activeSubmenu === item.id && (
                <div
                  ref={el => { submenuRefs.current[item.id] = el; }}
                  className={`absolute bg-white rounded-lg shadow-2xl border border-gray-200 py-1 min-w-[180px] z-50 ${
                    submenuFlipLeft ? 'right-full mr-1' : 'left-full ml-1'
                  } ${flipUp ? 'bottom-0' : 'top-0'}`}
                  onMouseLeave={() => setActiveSubmenu(null)}
                >
                  {item.submenu.map((subItem) => {
                    const SubIcon = subItem.icon;
                    return (
                      <button
                        key={subItem.id}
                        className={`w-full px-3 py-2 text-left text-sm hover:bg-gray-100 transition-colors flex items-center gap-3 ${subItem.danger ? 'text-red-600 hover:bg-red-50' : 'text-gray-700'
                          }`}
                        onClick={() => {
                          if (subItem.action) {
                            subItem.action();
                            onClose();
                          }
                        }}
                      >
                        {SubIcon && <SubIcon size={14} className={subItem.color || (subItem.danger ? "" : "text-gray-500")} />}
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
    </>
  );
};

// Edit Panel Component (appears when Edit Panel is clicked)
export const EditPanel = ({ shape, onUpdate, onClose }) => {
  const [color, setColor] = useState(shape?.fill || shapes.defaultFill);
  const [transparency, setTransparency] = useState(shape?.opacity * 100 || 100);
  const [saturation, setSaturation] = useState(100);
  const [glow, setGlow] = useState(0);

  return (
    <div className="fixed right-4 top-20 bg-white rounded-lg shadow-2xl border border-gray-200 p-4 w-72 z-50">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-gray-900 flex items-center gap-2">
          <Palette size={18} />
          Edit Panel
        </h3>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
          ✕
        </button>
      </div>

      <div className="space-y-4">
        {/* Color */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Color</label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={color}
              onChange={(e) => {
                setColor(e.target.value);
                onUpdate({ fill: e.target.value });
              }}
              className="w-12 h-8 rounded border border-gray-300 cursor-pointer"
            />
            <input
              type="text"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="flex-1 px-2 py-1 text-sm border border-gray-300 rounded"
            />
          </div>
        </div>

        {/* Transparency */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Transparency: {transparency}%
          </label>
          <input
            type="range"
            min="0"
            max="100"
            value={transparency}
            onChange={(e) => {
              setTransparency(e.target.value);
              onUpdate({ opacity: e.target.value / 100 });
            }}
            className="w-full"
          />
        </div>

        {/* Saturation */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Saturation: {saturation}%
          </label>
          <input
            type="range"
            min="0"
            max="200"
            value={saturation}
            onChange={(e) => setSaturation(e.target.value)}
            className="w-full"
          />
        </div>

        {/* Glow */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center gap-1">
            <Sparkles size={14} />
            Glow: {glow}px
          </label>
          <input
            type="range"
            min="0"
            max="20"
            value={glow}
            onChange={(e) => {
              setGlow(e.target.value);
              onUpdate({
                shadowBlur: e.target.value,
                shadowColor: color
              });
            }}
            className="w-full"
          />
        </div>
      </div>
    </div>
  );
};

// Demo Component
export default function ShapeToolsDemo() {
  const [contextMenu, setContextMenu] = useState(null);
  const [showEditPanel, setShowEditPanel] = useState(false);
  const [selectedShape, setSelectedShape] = useState({
    id: 'shape-1',
    fill: shapes.defaultFill,
    opacity: 1,
    locked: false
  });

  const handleContextMenu = (e) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY });
  };



  return (
    <div className="w-full h-screen bg-gradient-to-br from-gray-50 to-gray-100 flex items-center justify-center">
      <div className="text-center">
        <div
          className="inline-block bg-blue-500 text-white px-8 py-4 rounded-lg shadow-lg cursor-pointer hover:bg-blue-600 transition-colors"
          onContextMenu={handleContextMenu}
        >
          <div className="flex items-center gap-2">
            <Eye size={20} />
            <span className="font-medium">Right-click on this shape</span>
          </div>
        </div>

        <p className="mt-4 text-gray-600 text-sm">
          Right-click to open the context menu
        </p>

        {selectedShape.locked && (
          <div className="mt-4 inline-flex items-center gap-2 bg-yellow-50 text-yellow-700 px-3 py-1 rounded-full text-sm">
            <Lock size={14} />
            Shape is locked
          </div>
        )}
      </div>

      {contextMenu && (
        <ShapeContextMenu
          position={contextMenu}
          onClose={() => setContextMenu(null)}
          selectedShape={selectedShape}
          onUpdateShape={handleUpdateShape}
          onArrange={handleArrange}
          onFlip={handleFlip}
          onCrop={handleCrop}
          onAction={(action) => {
            if (action === "editPanel") {
              openEditPanel();
            }
          }}
        />
      )}


    </div>
  );
}