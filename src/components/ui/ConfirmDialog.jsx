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
 * actions         : [{ label, onClick, variant?: 'primary'|'secondary'|'danger', disabled? }]
 *                   Rendered right-to-left (last = primary / rightmost).
 * saving          : boolean     — hides actions and shows a spinner row.
 * onBackdropClick : () => void  — optional, fires when the dark backdrop is clicked.
 */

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

export default function ConfirmDialog({
    visible,
    title,
    message,
    variant = 'default',
    icon,
    actions = [],
    saving = false,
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
                    width: '420px', maxWidth: '92vw', overflow: 'hidden',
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
                        {actions.map((action, i) => {
                            const kind = action.variant || 'secondary';
                            const btnStyle = BTN_STYLES[kind] || BTN_STYLES.secondary;
                            return (
                                <button
                                    key={i}
                                    onClick={action.onClick}
                                    disabled={action.disabled}
                                    onMouseEnter={e => { if (!action.disabled) e.currentTarget.style.background = BTN_HOVER[kind] || BTN_HOVER.secondary; }}
                                    onMouseLeave={e => { e.currentTarget.style.background = btnStyle.background; }}
                                    style={{
                                        padding: '9px 18px', borderRadius: '10px', fontSize: '13.5px',
                                        cursor: action.disabled ? 'not-allowed' : 'pointer',
                                        opacity: action.disabled ? 0.5 : 1,
                                        transition: 'background 120ms ease-out',
                                        ...btnStyle,
                                    }}
                                >
                                    {action.label}
                                </button>
                            );
                        })}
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
