import React, { useRef, useState, useLayoutEffect, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Tooltip } from '@/components/ui';
import {
  FileText,
  Image as ImageIcon,
  ArrowUpToLine,
  PanelTop,
  AlignLeft,
} from 'lucide-react';
import { brand } from '@/theme/colors';
import { useI18n } from '@/features/i18n';

const MENU_GAP = 12;       // px between anchor and menu
const VIEWPORT_MARGIN = 8; // px from screen edge

const CONTENT_ITEMS = [
  {
    type: 'header',
    labelKey: 'poster.contentMenu.header',
    Icon: ArrowUpToLine,
  },
  {
    type: 'text',
    labelKey: 'poster.contentMenu.text',
    Icon: FileText,
  },
  {
    type: 'imageContainer',
    labelKey: 'poster.contentMenu.image',
    Icon: ImageIcon,
  },
];

const LAYOUT_ITEMS = [
  {
    type: 'title',
    labelKey: 'poster.contentMenu.title',
    Icon: PanelTop,
  },
  {
    type: 'section',
    labelKey: 'poster.contentMenu.section',
    Icon: AlignLeft,
  },
];

/**
 * FloatingContentMenu
 *
 * Props:
 *  menuType          — 'content' | 'layout'
 *  anchorX, anchorY  — screen-space (px) click position (anchor point)
 *  hasHeader         — boolean, whether the parent section already has a header
 *  onSelect(type)    — callback when an item is picked
 *  onClose           — callback to dismiss
 */
export default function FloatingContentMenu({
  menuType = 'content',
  anchorX,
  anchorY,
  hasHeader,
  onSelect,
  onClose,
}) {
  const { t } = useI18n();
  const menuRef = useRef(null);
  const [pos, setPos] = useState({ top: -9999, left: -9999, ready: false });

  const items = (menuType === 'layout' ? LAYOUT_ITEMS : CONTENT_ITEMS).filter((item) => {
    if (item.type === 'header' && hasHeader) return false;
    return true;
  });



  // Position the menu smartly after it mounts so we know its dimensions
  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;

    const { width, height } = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Default: horizontally centred above the anchor
    let left = anchorX - width / 2;
    let top  = anchorY - height - MENU_GAP;

    // Flip below if not enough room above
    if (top < VIEWPORT_MARGIN) {
      top = anchorY + MENU_GAP;
    }
    // Clamp left/right
    left = Math.max(VIEWPORT_MARGIN, Math.min(vw - width - VIEWPORT_MARGIN, left));
    // Clamp top/bottom
    top  = Math.max(VIEWPORT_MARGIN, Math.min(vh - height - VIEWPORT_MARGIN, top));

    setPos({ top, left, ready: true });
  }, [anchorX, anchorY]);

  // Use a ref for stable callbacks in event listeners
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  // Close on outside click
  useEffect(() => {
    const handler = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        onCloseRef.current?.();
      }
    };
    // slight delay so the opening click doesn't immediately close it
    const id = setTimeout(() => document.addEventListener('mousedown', handler), 50);
    return () => {
      clearTimeout(id);
      document.removeEventListener('mousedown', handler);
    };
  }, []);

  // Close on Escape
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'Escape') {
        onCloseRef.current?.();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  return createPortal(
    <div
      ref={menuRef}
      style={{
        position: 'fixed',
        top: pos.top,
        left: pos.left,
        opacity: pos.ready ? 1 : 0,
        transform: pos.ready ? 'scale(1) translateY(0)' : 'scale(0.9) translateY(6px)',
        transition: 'opacity 0.15s ease, transform 0.15s ease',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '6px',
        padding: '5px',
        background: '#ffffff',
        borderRadius: '10px',
        boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1), 0 0 0 1px rgba(0,0,0,0.05)',
        border: '1px solid rgba(0,0,0,0.1)',
        zIndex: 99999,
        pointerEvents: 'auto',
      }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Small arrow indicator */}
      <div style={{
        position: 'absolute',
        bottom: anchorY > pos.top + 50 ? '-6px' : 'auto',
        top: anchorY <= pos.top + 50 ? '-6px' : 'auto',
        left: '50%',
        transform: 'translateX(-50%) rotate(45deg)',
        width: '12px',
        height: '12px',
        background: 'white',
        borderBottom: anchorY > pos.top + 50 ? '1px solid rgba(0,0,0,0.1)' : 'none',
        borderRight: anchorY > pos.top + 50 ? '1px solid rgba(0,0,0,0.1)' : 'none',
        borderTop: anchorY <= pos.top + 50 ? '1px solid rgba(0,0,0,0.1)' : 'none',
        borderLeft: anchorY <= pos.top + 50 ? '1px solid rgba(0,0,0,0.1)' : 'none',
        zIndex: -1,
      }} />

      {items.map(({ type, labelKey, Icon }) => (
        <Tooltip key={type} label={t(labelKey)}>
          <button
            onClick={() => { onSelect(type); onClose(); }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '38px',
              height: '38px',
              borderRadius: '7px',
              border: 'none',
              background: '#F4F7F5',
              color: '#2A3F34',
              cursor: 'pointer',
              transition: 'all 0.15s cubic-bezier(0.4, 0, 0.2, 1)',
              position: 'relative',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = '#EAF1EC';
              e.currentTarget.style.color = brand.primary;
              e.currentTarget.style.transform = 'translateY(-1px)';
              e.currentTarget.style.boxShadow = '0 2px 4px rgba(0,0,0,0.05)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = '#F4F7F5';
              e.currentTarget.style.color = '#2A3F34';
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.boxShadow = 'none';
            }}
          >
            <Icon size={18} strokeWidth={2.2} />
          </button>
        </Tooltip>
      ))}
    </div>,
    document.body,
  );
}
