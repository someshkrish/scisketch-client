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
  Activity
} from 'lucide-react';
import { shapes } from '@/theme/colors';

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
  const isFlipEnabled = !['text', 'circle', 'line'].includes(selectedShape.type);

  if (!position) return null;

  const menuItems = [
    {
      id: 'edit',
      icon: Palette,
      label: 'Edit Panel',
      hasSubmenu: true,
      submenu: [
        { id: 'color', label: 'Color', type: 'color' },
        { id: 'transparency', label: 'Transparency', type: 'slider', min: 0, max: 100 },
        { id: 'saturation', label: 'Saturation', type: 'slider', min: 0, max: 200 },
        { id: 'glow', label: 'Glow', type: 'slider', min: 0, max: 20 }
      ]
    },
    {
      id: 'arrange',
      icon: Layers,
      label: 'Arrange',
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
      action: () => onAction('transform')
    },
    isFlipEnabled && {
      id: 'flip',
      icon: FlipHorizontal,
      label: 'Flip',
      hasSubmenu: true,
      submenu: [
        { id: 'flip-h', icon: FlipHorizontal, label: 'Flip Horizontal', action: () => onFlip('horizontal') },
        { id: 'flip-v', icon: FlipVertical, label: 'Flip Vertical', action: () => onFlip('vertical') }
      ]
    },
    {
      id: 'crop',
      icon: Crop,
      label: 'Crop',
      hasSubmenu: true,
      submenu: [
        { id: 'crop-shape', label: 'Crop Shape', action: () => onCrop('shape') },
        { id: 'outline-style', label: 'Outline Style', type: 'select' },
        { id: 'outline-color', label: 'Outline Color', type: 'color' },
        { id: 'reset-crop', label: 'Reset', action: () => onCrop('reset') }
      ]
    },
    {
      id: 'lock',
      icon: selectedShape?.locked ? Lock : Unlock,
      label: 'Lock',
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
      hasSubmenu: true,
      submenu: [
        { id: 'favorite', icon: Star, label: 'Favorite', action: () => onAction('favorite') },
        { id: 'cut', icon: Scissors, label: 'Cut', action: () => onAction('cut') },
        { id: 'copy', icon: Copy, label: 'Copy', action: () => onAction('copy') },
        { id: 'duplicate', icon: Files, label: 'Duplicate', action: () => onAction('duplicate') },
        { id: 'paste', icon: Clipboard, label: 'Paste', action: () => onAction('paste') },
        { id: 'delete', icon: Trash2, label: 'Delete', action: () => onAction('delete'), danger: true }
      ]
    },
    selectedShape?.type === 'pattern-line' && {
      id: 'curve',
      icon: Activity,
      label: selectedShape.tension > 0 ? 'Straight Mode' : 'Curve Mode',
      action: () => onUpdateShape({ tension: selectedShape.tension > 0 ? 0 : 0.5 })
    },
    selectedShape?.type === 'pattern-line' && selectedShape?.shapeType === 'circle' && {
      id: 'edit-radius',
      icon: Palette,
      label: 'Edit Radius',
      action: () => onAction('edit-radius')
    },
    selectedShape?.type === 'pattern-line' && selectedShape?.shapeType === 'rect' && {
      id: 'edit-rect',
      icon: Palette,
      label: 'Edit Dimensions',
      action: () => onAction('edit-rect')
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
        className="fixed bg-white rounded-lg shadow-2xl border border-gray-200 py-1 min-w-[200px] z-50"
        style={{
          left: position.x,
          top: position.y,
        }}
      >
        {menuItems.filter(Boolean).map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.id} className="relative">
              <button
                className={`w-full px-3 py-2 text-left text-sm hover:bg-gray-100 transition-colors flex items-center gap-3 ${
                  item.danger ? 'text-red-600 hover:bg-red-50' : 'text-gray-700'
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
                <Icon size={16} />
                <span className="flex-1">{item.label}</span>
                {item.hasSubmenu && <ChevronRight size={14} />}
              </button>

              {/* Submenu */}
              {item.hasSubmenu && activeSubmenu === item.id && (
                <div
                  className="absolute left-full top-0 ml-1 bg-white rounded-lg shadow-2xl border border-gray-200 py-1 min-w-[180px] z-50"
                  onMouseLeave={() => setActiveSubmenu(null)}
                >
                  {item.submenu.map((subItem) => {
                    const SubIcon = subItem.icon;
                    return (
                      <button
                        key={subItem.id}
                        className={`w-full px-3 py-2 text-left text-sm hover:bg-gray-100 transition-colors flex items-center gap-3 ${
                          subItem.danger ? 'text-red-600 hover:bg-red-50' : 'text-gray-700'
                        }`}
                        onClick={() => {
                          if (subItem.action) {
                            subItem.action();
                            onClose();
                          }
                        }}
                      >
                        {SubIcon && <SubIcon size={14} />}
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

  const handleUpdateShape = (updates) => {
    setSelectedShape((prev) => ({ ...prev, ...updates }));
  };

  const handleArrange = (direction) => {
    console.log('Arrange:', direction);
  };

  const handleFlip = (orientation) => {
    console.log('Flip:', orientation);
  };

  const handleCrop = (mode) => {
    console.log('Crop:', mode);
  };

  const handleAction = (action) => {
    if (action === 'edit') {
      setShowEditPanel(true);
    }

    if (action === 'lock') {
      setSelectedShape((prev) => ({ ...prev, locked: true }));
    }

    if (action === 'unlock') {
      setSelectedShape((prev) => ({ ...prev, locked: false }));
    }

    console.log('Action:', action);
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
          onAction={handleAction}
        />
      )}

        {showEditPanel && selectedShape && (
          <EditPanel
            shape={selectedShape}
            onUpdate={handleUpdateShape}
            onClose={() => setShowEditPanel(false)}
          />
        )}

    </div>
  );
}