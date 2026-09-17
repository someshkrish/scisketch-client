import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { PenTool, Image } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';
import { useI18n } from '@/features/i18n';

// Graph is deliberately excluded -- it needs a real account (dataset upload/chart
// rendering both require an authenticated owner server-side, see DOCUMENTATION.md
// §12), so it's not part of the anonymous "try it" funnel this menu is for.
const TRY_EDITOR_ITEMS = [
    { id: 'illustration', icon: PenTool, labelKey: 'nav.illustration', path: '/illustration' },
    { id: 'poster',       icon: Image,   labelKey: 'common.poster',   path: '/poster' },
];

/**
 * Shared "Illustration / Poster" picker behind any "try it"/"start creating" trigger --
 * used by the anonymous template gallery's sidebar and the landing page's hero CTA.
 * The trigger's own look is fully up to the caller (`renderTrigger`); this component
 * only owns the open/close state, outside-click handling, and the dropdown panel.
 */
export default function TryEditorMenu({ renderTrigger, align = 'left', menuWidth = '180px', fullWidth = false }) {
    const navigate = useNavigate();
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const containerRef = useRef(null);

    useEffect(() => {
        if (!open) return;
        function handleClickOutside(e) {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [open]);

    return (
        // inline-block (default) shrink-wraps to the trigger's own content, right for
        // the landing page's hero CTA sitting next to another button. fullWidth switches
        // to a block element instead, so a trigger with width:'100%' (the sidebar's "Try
        // our editor" button) actually stretches to fill its parent -- an inline-block's
        // width is otherwise driven by its content, making a 100%-width child circular.
        <div ref={containerRef} style={{ position: 'relative', display: fullWidth ? 'block' : 'inline-block', width: fullWidth ? '100%' : undefined }}>
            {renderTrigger({ open, toggle: () => setOpen(v => !v) })}

            {open && (
                <div style={{
                    position: 'absolute',
                    top: 'calc(100% + 6px)',
                    [align]: 0,
                    width: menuWidth,
                    background: '#FFFFFF',
                    borderRadius: '10px',
                    boxShadow: dashboard.menuShadow,
                    overflow: 'hidden',
                    zIndex: 300,
                    padding: '6px',
                    textAlign: 'left',
                }}>
                    {TRY_EDITOR_ITEMS.map(item => (
                        <button
                            key={item.id}
                            onClick={() => { setOpen(false); navigate(item.path); }}
                            style={{
                                width: '100%',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '10px',
                                background: 'none',
                                border: 'none',
                                cursor: 'pointer',
                                borderRadius: '8px',
                                padding: '8px',
                                textAlign: 'left',
                            }}
                            onMouseEnter={e => { e.currentTarget.style.background = dashboard.sidebarBg; }}
                            onMouseLeave={e => { e.currentTarget.style.background = 'none'; }}
                        >
                            <span style={{
                                width: '28px',
                                height: '28px',
                                borderRadius: '6px',
                                background: dashboard.sidebarActiveBg,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                            }}>
                                <item.icon size={14} color={brand.primary} />
                            </span>
                            <span style={{
                                fontFamily: 'Inter, sans-serif',
                                fontSize: '13px',
                                fontWeight: 500,
                                color: brand.primary,
                                flex: 1,
                            }}>
                                {t(item.labelKey)}
                            </span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
