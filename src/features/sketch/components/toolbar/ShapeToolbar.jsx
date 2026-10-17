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
  MousePointer2,
  Group,
  PenTool,
  Component,
  Ungroup
} from 'lucide-react';
import { shapes } from '@/theme/colors';
import { CONVERTIBLE_SHAPE_TYPES } from '@/utils';
import { useI18n } from '@/features/i18n';

/**
 * Right-click menu for the canvas selection (Phase 6c, audit A5). Also
 * renders for a multi-object selection now, where `selectedShape` is null
 * (it's only ever set for a single object, see CanvasArea.jsx) -- every
 * selectedShape.* read below is written to tolerate that.
 * - (Phase 6f) Lock read `selectedShape.locked`, but `.locked` lives at
 *   `.properties.locked` on a raw scene-graph node -- always false, so this
 *   button only ever dispatched 'lock', never 'unlock'. Fixed.
 */
export const ShapeContextMenu = ({
  position,
  onClose,
  selectedShape,
  isInstanceSelected = false,
  onEditMaster,
  onUpdateShape,
  onArrange,
  onFlip,
  onCrop,
  onAction
}) => {
  const { t } = useI18n();
  const MENU_WIDTH = 224;
  const MENU_RADIUS = 14;

  const [activeSubmenu, setActiveSubmenu] = useState(null);
  const [adjustedPosition, setAdjustedPosition] = useState(null);
  const [submenuFlipLeft, setSubmenuFlipLeft] = useState(false);
  const [submenuFlipUp, setSubmenuFlipUp] = useState({});
  const menuRef = React.useRef(null);
  const submenuRefs = React.useRef({});
  const closeSubmenuTimerRef = React.useRef(null);

  // A diagonal mouse move from a submenu-triggering item toward its submenu
  // panel (e.g. "Boolean" -> "Union") briefly crosses whatever row sits
  // between them, and that row's own onMouseEnter used to close the submenu
  // immediately -- the classic nested-menu "safe triangle" problem. Closing
  // on a short delay instead (cancelled if the submenu or its trigger is
  // re-entered in time) is the standard fix every OS/UI-library context menu
  // uses. Shared here so it fixes every submenu (Align, Flip, Boolean), not
  // just the one that got reported.
  const cancelSubmenuClose = () => {
    if (closeSubmenuTimerRef.current) {
      clearTimeout(closeSubmenuTimerRef.current);
      closeSubmenuTimerRef.current = null;
    }
  };
  const scheduleSubmenuClose = () => {
    cancelSubmenuClose();
    closeSubmenuTimerRef.current = setTimeout(() => {
      setActiveSubmenu(null);
      closeSubmenuTimerRef.current = null;
    }, 200);
  };
  React.useEffect(() => () => cancelSubmenuClose(), []);

  const isMulti = !selectedShape;
  const isFlipEnabled = !isMulti && !['text', 'circle', 'line', 'arrow', 'freehand', 'pencil', 'connector', 'polyline'].includes(selectedShape.type);
  const isCropEnabled = !isMulti && ['image', 'img', 'sprite'].includes(selectedShape.type);
  const isLineType = !isMulti && ['line', 'arrow', 'freehand', 'pencil', 'connector', 'polyline'].includes(selectedShape.type);

  const safeCall = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };

  // Position adjustment — keep menu inside viewport
  React.useLayoutEffect(() => {
    if (!menuRef.current || !position) return;
    const menu = menuRef.current;
    const rect = menu.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    let newX = position.x;
    let newY = position.y;
    let flipLeft = false;
    if (position.x + rect.width > viewportWidth - 10) {
      newX = Math.max(10, position.x - rect.width);
      flipLeft = true;
    }
    if (position.y + rect.height > viewportHeight - 10) {
      newY = Math.max(10, viewportHeight - rect.height - 10);
    }
    setSubmenuFlipLeft(flipLeft);
    setAdjustedPosition({ x: newX, y: newY });
  }, [position]);

  // Vertical flip detection for submenus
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
  const menuPos = adjustedPosition || position;

  // ── Design tokens ───────────────────────────────────────────────────────
  const menuContainerStyle = {
    position: 'fixed',
    left: menuPos.x,
    top: menuPos.y,
    width: MENU_WIDTH,
    padding: 6,
    background: 'rgba(255,255,255,.98)',
    border: '1px solid #E2E8F0',
    borderRadius: MENU_RADIUS,
    boxShadow: '0 2px 8px rgba(15,23,42,.06), 0 12px 32px -14px rgba(15,23,42,.2)',
    zIndex: 50,
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', system-ui, sans-serif",
  };

  const itemBase = {
    width: '100%',
    height: 32,
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '0 9px',
    border: 'none',
    background: 'transparent',
    borderRadius: 9,
    cursor: 'pointer',
    fontSize: 12.5,
    color: '#0F172A',
    textAlign: 'left',
    transition: 'background 0.15s ease',
    boxSizing: 'border-box',
    userSelect: 'none',
  };

  const divider = { height: 1, background: '#F1F5F9', margin: '5px 7px' };
  const sectionLabel = { padding: '6px 9px 4px', fontSize: 10.5, fontWeight: 620, letterSpacing: '.06em', textTransform: 'uppercase', color: '#94A3B8' };

  const getSubmenuContainerStyle = (flipUp, flipLeft) => ({
    position: 'absolute',
    background: 'rgba(255,255,255,.98)',
    border: '1px solid #E2E8F0',
    borderRadius: MENU_RADIUS,
    boxShadow: '0 2px 8px rgba(15,23,42,.06), 0 12px 32px -14px rgba(15,23,42,.2)',
    padding: 6,
    minWidth: 200,
    zIndex: 51,
    ...(flipLeft ? { right: '100%', marginRight: 6 } : { left: '100%', marginLeft: 6 }),
    ...(flipUp ? { bottom: 0 } : { top: 0 }),
  });

  // Reusable menu item with local hover state. isSubmenuItem marks an item
  // rendered *inside* a submenu panel (e.g. Union/Subtract) -- entering one
  // must cancel any pending close, not schedule one, or the submenu closes
  // out from under the cursor the moment the user stops moving on it.
  const MenuItem = ({ icon: Icon, label, shortcut, danger, onClick, hasSubmenu, submenuId, isActive, isSubmenuItem = false }) => {
    const [hovered, setHovered] = useState(false);
    const bg = hovered
      ? (danger ? '#FEF2F2' : '#F1F5F9')
      : (isActive ? '#F1F5F9' : 'transparent');
    return (
      <button
        style={{ ...itemBase, background: bg, color: danger ? '#EF4444' : '#0F172A' }}
        onClick={onClick}
        onMouseEnter={() => {
          setHovered(true);
          if (hasSubmenu) {
            cancelSubmenuClose();
            setActiveSubmenu(submenuId);
          } else if (isSubmenuItem) {
            cancelSubmenuClose();
          } else {
            scheduleSubmenuClose();
          }
        }}
        onMouseLeave={() => setHovered(false)}
      >
        {Icon && <Icon size={15} style={{ color: danger ? '#EF4444' : '#475569', flexShrink: 0 }} />}
        <span style={{ flex: 1 }}>{label}</span>
        {shortcut && (
          <span style={{ fontSize: 11, color: danger ? '#FCA5A5' : '#94A3B8', flexShrink: 0 }}>
            {shortcut}
          </span>
        )}
        {hasSubmenu && <ChevronRight size={13} style={{ color: '#94A3B8', flexShrink: 0 }} />}
      </button>
    );
  };

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-40" onClick={onClose} />

      {/* Main menu */}
      <div ref={menuRef} style={menuContainerStyle}>

        {/* ── Clipboard ── */}
        {/* SC2c -- onEditMaster is set only for instance children outside Edit master, where the handlers
            refuse these restructuring actions; don't offer what would only show a notice. SC4 -- Duplicate
            works on the whole selection (a group or symbol instance is "multi" here, being several leaves). */}
        {!onEditMaster && (
          <MenuItem
            icon={Files}
            label={t('common.duplicate')}
            shortcut="⌘D"
            onClick={() => { safeCall(onAction, 'duplicate'); onClose(); }}
          />
        )}
        {isMulti && !onEditMaster && <div style={divider} />}
        {!isMulti && (
          <>
            <MenuItem
              icon={Copy}
              label={t('sketch.contextMenu.copyStyle')}
              shortcut="⌥⌘C"
              onClick={() => { safeCall(onAction, 'copy'); onClose(); }}
            />
            {selectedShape && CONVERTIBLE_SHAPE_TYPES.has(selectedShape.type) && (
              <MenuItem
                icon={PenTool}
                label={t('sketch.contextMenu.convertToPath')}
                onClick={() => { safeCall(onAction, 'convertToPath'); onClose(); }}
              />
            )}
            <div style={divider} />
          </>
        )}

        {/* ── Arrange ── */}
        <div style={sectionLabel}>{t('sketch.contextMenu.arrange')}</div>
        {isMulti && !onEditMaster && (
          <MenuItem
            icon={Group}
            label={t('sketch.contextMenu.group')}
            shortcut="⌘G"
            onClick={() => { safeCall(onAction, 'group'); onClose(); }}
          />
        )}
        {isMulti && !isInstanceSelected && !onEditMaster && (
          <MenuItem
            icon={Component}
            label={t('sketch.contextMenu.createSymbol')}
            onClick={() => { safeCall(onAction, 'createSymbol'); onClose(); }}
          />
        )}
        {onEditMaster && (
          <MenuItem
            icon={PenTool}
            label={t('sketch.contextMenu.editMaster')}
            onClick={() => { safeCall(onEditMaster); onClose(); }}
          />
        )}
        {isInstanceSelected && (
          <MenuItem
            icon={PenTool}
            label={t('sketch.contextMenu.editMaster')}
            onClick={() => { safeCall(onAction, 'editMaster'); onClose(); }}
          />
        )}
        {isInstanceSelected && (
          <MenuItem
            icon={Ungroup}
            label={t('sketch.contextMenu.detachInstance')}
            onClick={() => { safeCall(onAction, 'detachInstance'); onClose(); }}
          />
        )}
        {isMulti && !onEditMaster && (
          <div style={{ position: 'relative' }}>
            <MenuItem
              label={t('sketch.contextMenu.boolean')}
              hasSubmenu
              submenuId="boolean"
              isActive={activeSubmenu === 'boolean'}
            />
            {activeSubmenu === 'boolean' && (
              <div
                ref={el => { submenuRefs.current['boolean'] = el; }}
                style={getSubmenuContainerStyle(submenuFlipUp['boolean'], submenuFlipLeft)}
                onMouseEnter={cancelSubmenuClose}
                onMouseLeave={scheduleSubmenuClose}
              >
                {[
                  { label: t('sketch.contextMenu.union'),     act: 'booleanUnite' },
                  { label: t('sketch.contextMenu.subtract'),  act: 'booleanSubtract' },
                  { label: t('sketch.contextMenu.intersect'), act: 'booleanIntersect' },
                  { label: t('sketch.contextMenu.exclude'),   act: 'booleanExclude' },
                ].map(item => (
                  <MenuItem
                    key={item.act}
                    label={item.label}
                    isSubmenuItem
                    onClick={() => { safeCall(onAction, item.act); onClose(); }}
                  />
                ))}
              </div>
            )}
          </div>
        )}
        <MenuItem
          icon={ChevronsUp}
          label={t('sketch.contextMenu.bringToFront')}
          shortcut="⌘⇧]"
          onClick={() => { safeCall(onArrange, 'front'); onClose(); }}
        />
        <MenuItem
          icon={ArrowUp}
          label={t('sketch.contextMenu.bringForward')}
          shortcut="⌘]"
          onClick={() => { safeCall(onArrange, 'forward'); onClose(); }}
        />
        <MenuItem
          icon={ArrowDown}
          label={t('sketch.contextMenu.sendBackward')}
          shortcut="⌘["
          onClick={() => { safeCall(onArrange, 'backward'); onClose(); }}
        />
        <MenuItem
          icon={ChevronsDown}
          label={t('sketch.contextMenu.sendToBack')}
          shortcut="⌘⇧["
          onClick={() => { safeCall(onArrange, 'back'); onClose(); }}
        />

        {/* Align submenu (non-line shapes only) */}
        {!isLineType && (
          <div style={{ position: 'relative' }}>
            <MenuItem
              icon={BoxSelect}
              label={t('sketch.contextMenu.align')}
              hasSubmenu
              submenuId="align"
              isActive={activeSubmenu === 'align'}
            />
            {activeSubmenu === 'align' && (
              <div
                ref={el => { submenuRefs.current['align'] = el; }}
                style={getSubmenuContainerStyle(submenuFlipUp['align'], submenuFlipLeft)}
                onMouseEnter={cancelSubmenuClose}
                onMouseLeave={scheduleSubmenuClose}
              >
                {[
                  { label: t('sketch.contextMenu.alignLeft'),   act: 'alignLeft' },
                  { label: t('sketch.contextMenu.alignCenter'), act: 'alignCenter' },
                  { label: t('sketch.contextMenu.alignRight'),  act: 'alignRight' },
                  { label: t('sketch.contextMenu.alignTop'),    act: 'alignTop' },
                  { label: t('sketch.contextMenu.alignMiddle'), act: 'alignMiddle' },
                  { label: t('sketch.contextMenu.alignBottom'), act: 'alignBottom' },
                ].map(item => (
                  <MenuItem
                    key={item.act}
                    label={item.label}
                    isSubmenuItem
                    onClick={() => { safeCall(onAction, item.act); onClose(); }}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {!isMulti && <div style={divider} />}

        {/* ── Tools (single-object only for now) ── */}
        {!isMulti && (
          <>
            <MenuItem
              icon={Palette}
              label={t('sketch.contextMenu.editPanel')}
              onClick={() => { safeCall(onAction, 'editPanel'); onClose(); }}
            />
            {!isLineType && (
              <MenuItem
                icon={Sparkles}
                label={t('sketch.contextMenu.aiEnhance')}
                onClick={() => { safeCall(onAction, 'ai'); onClose(); }}
              />
            )}
          </>
        )}

        {/* Flip submenu */}
        {isFlipEnabled && (
          <div style={{ position: 'relative' }}>
            <MenuItem
              icon={FlipHorizontal}
              label={t('sketch.contextMenu.flip')}
              hasSubmenu
              submenuId="flip"
              isActive={activeSubmenu === 'flip'}
            />
            {activeSubmenu === 'flip' && (
              <div
                ref={el => { submenuRefs.current['flip'] = el; }}
                style={getSubmenuContainerStyle(submenuFlipUp['flip'], submenuFlipLeft)}
                onMouseEnter={cancelSubmenuClose}
                onMouseLeave={scheduleSubmenuClose}
              >
                <MenuItem icon={FlipHorizontal} label={t('sketch.contextMenu.flipHorizontal')} isSubmenuItem onClick={() => { safeCall(onFlip, 'horizontal'); onClose(); }} />
                <MenuItem icon={FlipVertical}   label={t('sketch.contextMenu.flipVertical')} isSubmenuItem onClick={() => { safeCall(onFlip, 'vertical');   onClose(); }} />
              </div>
            )}
          </div>
        )}

        {/* Crop */}
        {isCropEnabled && (
          <MenuItem
            icon={Crop}
            label={t('sketch.contextMenu.crop')}
            onClick={() => { safeCall(onCrop, 'shape'); onClose(); }}
          />
        )}

        {/* Favorite (single-object only for now) */}
        {!isMulti && (
          <MenuItem
            icon={Star}
            label={t('sketch.contextMenu.addToFavorites')}
            onClick={() => { safeCall(onAction, 'favorite'); onClose(); }}
          />
        )}

        <div style={divider} />

        {/* ── Lock (single-object only -- handleUpdateShape doesn't support
             multi yet) / Delete (already multi-safe) ── */}
        {!isMulti && !onEditMaster && (
          <MenuItem
            icon={selectedShape?.properties?.locked ? Lock : Unlock}
            label={selectedShape?.properties?.locked ? t('sketch.contextMenu.unlock') : t('sketch.contextMenu.lock')}
            onClick={() => { safeCall(onAction, selectedShape?.properties?.locked ? 'unlock' : 'lock'); onClose(); }}
          />
        )}
        <MenuItem
          icon={Trash2}
          label={t('common.delete')}
          shortcut="⌫"
          danger
          onClick={() => { safeCall(onAction, 'delete'); onClose(); }}
        />
      </div>
    </>
  );
};

// ── Edit Panel (legacy, remains intact) ─────────────────────────────────────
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
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600">✕</button>
      </div>

      <div className="space-y-4">
        {/* Color */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Color</label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={color}
              onChange={(e) => { setColor(e.target.value); onUpdate({ fill: e.target.value }); }}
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
            type="range" min="0" max="100" value={transparency}
            onChange={(e) => { setTransparency(e.target.value); onUpdate({ opacity: e.target.value / 100 }); }}
            className="w-full"
          />
        </div>

        {/* Saturation */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Saturation: {saturation}%
          </label>
          <input
            type="range" min="0" max="200" value={saturation}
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
            type="range" min="0" max="20" value={glow}
            onChange={(e) => { setGlow(e.target.value); onUpdate({ shadowBlur: e.target.value, shadowColor: color }); }}
            className="w-full"
          />
        </div>
      </div>
    </div>
  );
};
