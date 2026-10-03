/**
 * ConfirmDialog — generic centered modal dialog.
 *
 * Props
 * ─────
 * visible         : boolean
 * title           : string | ReactNode
 * message         : string | ReactNode
 * variant         : 'default' | 'warning' | 'error' | 'success'
 *                   Controls the icon badge tint. Title/message stay neutral --
 *                   the badge alone carries the severity signal.
 * icon            : ReactNode   — custom icon rendered inside the badge.
 *                   If omitted, a sensible default is shown per variant.
 * actions         : [{ label, onClick?, variant?: 'primary'|'secondary'|'danger', disabled?,
 *                        menu?: [{ label, description?, onClick, disabled? }] }]
 *                   Rendered right-to-left (last = primary / rightmost).
 *                   `menu` turns the button into a dropdown that groups several related choices
 *                   behind one control (label + chevron opens the list). If `onClick` is ALSO given
 *                   it becomes a split button: the label runs onClick, the chevron opens the menu.
 * saving          : boolean     — hides actions and shows a spinner row.
 * width           : number      — card width in px (default 420; always capped at 92vw). Use for dialogs hosting a form or wide content.
 * onBackdropClick : () => void  — optional, fires when the dark backdrop is clicked.
 */

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { brand, feedback } from '@/theme/colors';

function hexToRgba(hex, alpha) {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const VARIANT_ACCENT = {
    default: brand.accent,
    warning: feedback.warning.accent,
    error:   feedback.error.accent,
    success: feedback.success.accent,
};

const DEFAULT_ICONS = {
    default: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"/>
            <line x1="12" y1="8" x2="12" y2="12"/>
            <line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
    ),
    warning: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
            <line x1="12" y1="9" x2="12" y2="13"/>
            <line x1="12" y1="17" x2="12.01" y2="17"/>
        </svg>
    ),
    error: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"/>
            <line x1="12" y1="8" x2="12" y2="12"/>
            <line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
    ),
    success: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12"/>
        </svg>
    ),
};

const BTN_STYLES = {
    primary: {
        background: brand.primary, color: brand.white,
        border: '1px solid transparent', fontWeight: 600,
        boxShadow: `0 1px 2px ${hexToRgba(brand.primary, 0.25)}`,
    },
    secondary: {
        background: brand.secondary, color: brand.primary,
        border: '1px solid transparent', fontWeight: 600,
    },
    danger: {
        background: feedback.error.accent, color: brand.white,
        border: '1px solid transparent', fontWeight: 600,
        boxShadow: `0 1px 2px ${hexToRgba(feedback.error.accent, 0.3)}`,
    },
};

const BTN_HOVER = {
    primary: brand.primaryHover,
    secondary: '#E2E8E0',
    danger: '#B91C1C',
};

const MENU_GAP = 6;
const MENU_ITEM_HEIGHT = 58;

function Chevron({ open }) {
    return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
            strokeLinecap="round" strokeLinejoin="round"
            style={{ transition: 'transform 120ms ease-out', transform: open ? 'rotate(180deg)' : 'none' }}>
            <polyline points="6 9 12 15 18 9" />
        </svg>
    );
}

function ActionButton({ action }) {
    const kind = action.variant || 'secondary';
    const btnStyle = BTN_STYLES[kind] || BTN_STYLES.secondary;
    const hasMenu = Array.isArray(action.menu) && action.menu.length > 0;
    const isSplit = hasMenu && !!action.onClick;

    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState(null);
    const wrapRef = useRef(null);
    const menuRef = useRef(null);

    useLayoutEffect(() => {
        if (!open || !wrapRef.current) return;
        const rect = wrapRef.current.getBoundingClientRect();
        const needed = action.menu.length * MENU_ITEM_HEIGHT + 12;
        const openUp = window.innerHeight - rect.bottom < needed + MENU_GAP && rect.top > needed;
        setPos({
            right: window.innerWidth - rect.right,
            minWidth: Math.max(rect.width, 250),
            ...(openUp ? { bottom: window.innerHeight - rect.top + MENU_GAP } : { top: rect.bottom + MENU_GAP }),
        });
    }, [open, action.menu]);

    useEffect(() => {
        if (!open) return undefined;
        // Capture phase, and the click is swallowed: dismissing the menu must not also fire the
        // dialog's own backdrop click (which would close the whole dialog).
        const onClickOutside = (e) => {
            if (wrapRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
            e.stopPropagation();
            e.preventDefault();
            setOpen(false);
        };
        const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
        document.addEventListener('click', onClickOutside, true);
        document.addEventListener('keydown', onKey, true);
        return () => {
            document.removeEventListener('click', onClickOutside, true);
            document.removeEventListener('keydown', onKey, true);
        };
    }, [open]);

    const disabled = action.disabled;
    const baseButton = {
        padding: '9px 18px', borderRadius: '10px', fontSize: '13.5px',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        transition: 'background 120ms ease-out',
        display: 'inline-flex', alignItems: 'center', gap: '8px',
        ...btnStyle,
    };
    const hoverOn = (e) => { if (!disabled) e.currentTarget.style.background = BTN_HOVER[kind] || BTN_HOVER.secondary; };
    const hoverOff = (e) => { e.currentTarget.style.background = btnStyle.background; };

    if (!hasMenu) {
        return (
            <button onClick={action.onClick} disabled={disabled}
                onMouseEnter={hoverOn} onMouseLeave={hoverOff} style={baseButton}>
                {action.label}
            </button>
        );
    }

    const divider = kind === 'secondary' ? 'rgba(45,74,62,0.18)' : 'rgba(255,255,255,0.3)';
    return (
        <div ref={wrapRef} style={{ display: 'inline-flex' }}>
            {isSplit && (
                <button onClick={action.onClick} disabled={disabled}
                    onMouseEnter={hoverOn} onMouseLeave={hoverOff}
                    style={{ ...baseButton, borderTopRightRadius: 0, borderBottomRightRadius: 0, borderRight: `1px solid ${divider}` }}>
                    {action.label}
                </button>
            )}
            <button
                onClick={() => setOpen((v) => !v)}
                disabled={disabled}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={isSplit ? undefined : action.label}
                onMouseEnter={hoverOn} onMouseLeave={hoverOff}
                style={isSplit
                    ? { ...baseButton, padding: '9px 10px', borderTopLeftRadius: 0, borderBottomLeftRadius: 0 }
                    : baseButton}
            >
                {!isSplit && action.label}
                <Chevron open={open} />
            </button>
            {open && pos && createPortal(
                <div
                    ref={menuRef}
                    role="menu"
                    style={{
                        position: 'fixed', zIndex: 10001, ...pos,
                        background: brand.white, borderRadius: '14px', padding: '6px',
                        border: `1px solid ${brand.border}`,
                        boxShadow: '0 12px 28px rgba(16,24,20,0.16), 0 2px 6px rgba(16,24,20,0.06)',
                        fontFamily: 'Inter, sans-serif',
                        animation: 'cd-card-in 140ms cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                >
                    {action.menu.map((item, i) => (
                        <button
                            key={i}
                            role="menuitem"
                            disabled={item.disabled}
                            onClick={() => { setOpen(false); item.onClick?.(); }}
                            onMouseEnter={(e) => { if (!item.disabled) e.currentTarget.style.background = brand.secondary; }}
                            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                            style={{
                                display: 'block', width: '100%', textAlign: 'left', border: 'none', background: 'transparent',
                                padding: '9px 12px', borderRadius: '9px',
                                cursor: item.disabled ? 'not-allowed' : 'pointer', opacity: item.disabled ? 0.5 : 1,
                            }}
                        >
                            <div style={{ fontSize: '13.5px', fontWeight: 600, color: brand.primary }}>{item.label}</div>
                            {item.description && (
                                <div style={{ fontSize: '12px', color: '#5B6B63', marginTop: '2px' }}>{item.description}</div>
                            )}
                        </button>
                    ))}
                </div>,
                document.body,
            )}
        </div>
    );
}

export default function ConfirmDialog({
    visible,
    title,
    message,
    variant = 'default',
    icon,
    actions = [],
    saving = false,
    width = 420,
    onBackdropClick,
}) {
    if (!visible) return null;

    const accent = VARIANT_ACCENT[variant] || VARIANT_ACCENT.default;
    const resolvedIcon = icon !== undefined ? icon : DEFAULT_ICONS[variant] ?? DEFAULT_ICONS.default;

    return createPortal(
        <div
            onClick={onBackdropClick}
            style={{
                position: 'fixed', inset: 0, zIndex: 10000,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: 'rgba(10, 20, 16, 0.48)', backdropFilter: 'blur(6px)',
                fontFamily: 'Inter, sans-serif',
                animation: 'cd-backdrop-in 160ms ease-out',
            }}
        >
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    background: brand.white, borderRadius: '20px',
                    boxShadow: '0 1px 2px rgba(16,24,20,0.04), 0 12px 28px rgba(16,24,20,0.16), 0 24px 56px rgba(16,24,20,0.10)',
                    width: `${width}px`, maxWidth: '92vw', overflow: 'hidden',
                    padding: '28px 28px 24px',
                    animation: 'cd-card-in 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
            >
                {/* ── Icon badge ── */}
                <div style={{
                    width: '48px', height: '48px', borderRadius: '14px', flexShrink: 0,
                    background: hexToRgba(accent, 0.13), color: accent,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    marginBottom: '18px',
                }}>
                    {resolvedIcon}
                </div>

                {/* ── Title + message ── */}
                <div style={{ fontWeight: 700, fontSize: '17px', color: '#141B17', letterSpacing: '-0.01em', marginBottom: '8px' }}>
                    {title}
                </div>
                <div style={{ fontSize: '14px', color: '#5B6B63', lineHeight: '1.6' }}>
                    {message}
                </div>

                {/* ── Saving state ── */}
                {saving && (
                    <div style={{ marginTop: '22px', fontSize: '13px', color: '#5B6B63', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={brand.primary} strokeWidth="2.5" strokeLinecap="round" style={{ animation: 'cd-spin 0.9s linear infinite' }}>
                            <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
                        </svg>
                        Saving…
                    </div>
                )}

                {/* ── Actions ── */}
                {!saving && actions.length > 0 && (
                    <div style={{
                        marginTop: '24px',
                        display: 'flex', gap: '10px', justifyContent: 'flex-end', flexWrap: 'wrap',
                    }}>
                        {actions.map((action, i) => <ActionButton key={i} action={action} />)}
                    </div>
                )}
            </div>
            <style>{`
                @keyframes cd-backdrop-in { from { opacity: 0; } to { opacity: 1; } }
                @keyframes cd-card-in {
                    from { opacity: 0; transform: scale(0.96) translateY(6px); }
                    to   { opacity: 1; transform: scale(1) translateY(0); }
                }
                @keyframes cd-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
            `}</style>
        </div>,
        document.body
    );
}
