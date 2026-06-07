/**
 * ConfirmDialog — generic centered modal dialog.
 *
 * Props
 * ─────
 * visible         : boolean
 * title           : string | ReactNode
 * message         : string | ReactNode
 * variant         : 'default' | 'warning' | 'error' | 'success'
 *                   Controls the header strip + icon circle color.
 * icon            : ReactNode   — custom icon rendered inside the circle.
 *                   If omitted, a sensible default is shown per variant.
 * actions         : [{ label, onClick, variant?: 'primary'|'secondary'|'danger', disabled? }]
 *                   Rendered right-to-left (last = primary / rightmost).
 * saving          : boolean     — hides actions and shows a spinner strip.
 * onBackdropClick : () => void  — optional, fires when the dark backdrop is clicked.
 */

import { createPortal } from 'react-dom';


const VARIANTS = {
    default: {
        headerBg:     '#EFF1E9',
        headerBorder: '#D1D5D0',
        iconBg:       '#2D4A3E',
        titleColor:   '#2D4A3E',
        msgColor:     '#4B6358',
    },
    warning: {
        headerBg:     '#EFF1E9',
        headerBorder: '#D1D5D0',
        iconBg:       '#2D4A3E',
        titleColor:   '#2D4A3E',
        msgColor:     '#4B6358',
    },
    error: {
        headerBg:     '#FEF2F2',
        headerBorder: '#FCA5A5',
        iconBg:       '#DC2626',
        titleColor:   '#991B1B',
        msgColor:     '#7F1D1D',
    },
    success: {
        headerBg:     '#E8F5E9',
        headerBorder: '#A7D5B5',
        iconBg:       '#2F8F6A',
        titleColor:   '#1a5c3f',
        msgColor:     '#2D4A3E',
    },
};

const DEFAULT_ICONS = {
    default: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#4CAF8E" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"/>
            <line x1="12" y1="8" x2="12" y2="12"/>
            <line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
    ),
    warning: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#4CAF8E" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
            <line x1="12" y1="9" x2="12" y2="13"/>
            <line x1="12" y1="17" x2="12.01" y2="17"/>
        </svg>
    ),
    error: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"/>
            <line x1="12" y1="8" x2="12" y2="12"/>
            <line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
    ),
    success: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12"/>
        </svg>
    ),
};

const BTN_STYLES = {
    primary: {
        background: '#2D4A3E', color: '#fff',
        border: 'none', fontWeight: 600,
    },
    secondary: {
        background: '#EFF1E9', color: '#2D4A3E',
        border: '1px solid #D1D5D0', fontWeight: 500,
    },
    danger: {
        background: '#FEF2F2', color: '#DC2626',
        border: '1px solid #FCA5A5', fontWeight: 500,
    },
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

    const theme = VARIANTS[variant] || VARIANTS.default;
    const resolvedIcon = icon !== undefined ? icon : DEFAULT_ICONS[variant] ?? DEFAULT_ICONS.default;

    return createPortal(
        <div
            onClick={onBackdropClick}
            style={{
                position: 'fixed', inset: 0, zIndex: 10000,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: 'rgba(7, 20, 14, 0.55)', backdropFilter: 'blur(4px)',
                fontFamily: 'Inter, sans-serif',
            }}
        >
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    background: '#FAFAF8', borderRadius: '16px',
                    border: '1px solid #D1D5D0',
                    boxShadow: '0 8px 40px rgba(0,0,0,0.22)',
                    width: '400px', maxWidth: '92vw', overflow: 'hidden',
                }}
            >
                {/* ── Header strip ── */}
                <div style={{
                    background: theme.headerBg,
                    borderBottom: `1px solid ${theme.headerBorder}`,
                    padding: '18px 20px 16px',
                    display: 'flex', alignItems: 'flex-start', gap: '12px',
                }}>
                    <div style={{
                        width: '36px', height: '36px', borderRadius: '50%', flexShrink: 0,
                        background: theme.iconBg,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                        {resolvedIcon}
                    </div>
                    <div>
                        <div style={{ fontWeight: 700, fontSize: '15px', color: theme.titleColor, marginBottom: '4px' }}>
                            {title}
                        </div>
                        <div style={{ fontSize: '13px', color: theme.msgColor, lineHeight: '1.55' }}>
                            {message}
                        </div>
                    </div>
                </div>

                {/* ── Saving state ── */}
                {saving && (
                    <div style={{ padding: '14px 20px', fontSize: '13px', color: '#4B6358', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#2D4A3E" strokeWidth="2.5" strokeLinecap="round" style={{ animation: 'spin 1s linear infinite' }}>
                            <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
                        </svg>
                        Saving…
                        <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
                    </div>
                )}

                {/* ── Actions ── */}
                {!saving && actions.length > 0 && (
                    <div style={{
                        padding: '14px 20px 18px',
                        display: 'flex', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap',
                    }}>
                        {actions.map((action, i) => {
                            const btnStyle = BTN_STYLES[action.variant || 'secondary'] || BTN_STYLES.secondary;
                            return (
                                <button
                                    key={i}
                                    onClick={action.onClick}
                                    disabled={action.disabled}
                                    style={{
                                        padding: '8px 16px', borderRadius: '8px', fontSize: '13px',
                                        cursor: action.disabled ? 'not-allowed' : 'pointer',
                                        opacity: action.disabled ? 0.5 : 1,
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
        </div>,
        document.body
    );
}
