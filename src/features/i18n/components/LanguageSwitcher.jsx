import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Languages, ChevronDown, Check } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';
import { useI18n } from '@/features/i18n/I18nContext';

/**
 * Language switcher -- reused in PublicLayout's header (anonymous visitors), TopNavBar's
 * right-actions cluster (authenticated dashboard), and as a settings-card control on
 * AccountSettingsPage. Plain text list (native name only, no per-language color badge
 * or flag) -- Selecting a language reloads the page (see I18nContext's setLocale)
 * rather than trying to live-update every mounted consumer.
 *
 * `menuAlign="end"` by default since most call sites sit near the right edge of their
 * container (the "Try our editor" dropdown earlier this session clipped for exactly
 * this reason when left un-aligned).
 */
export default function LanguageSwitcher({ menuAlign = 'end', buttonClassName = '', iconOnly = false }) {
    const { locale, locales, setLocale, t } = useI18n();
    const [open, setOpen] = useState(false);
    const [position, setPosition] = useState({ top: 0, left: 0, width: 0 });
    const buttonRef = useRef(null);
    const menuRef = useRef(null);

    const current = locales.find(l => l.code === locale) || locales[0];

    // Boundary-aware, mirroring the flip logic SketchGrid's card menu already uses:
    // prefer opening below the trigger, but flip above it when there isn't enough
    // room before the viewport's bottom edge (e.g. AccountSettingsPage's "Language"
    // card, which often sits near the bottom of the scrolled page). The menu uses
    // `position: fixed`, so these coordinates stay viewport-relative -- no scrollX/Y.
    const updatePosition = () => {
        if (!buttonRef.current) return;
        const rect = buttonRef.current.getBoundingClientRect();
        const menuWidth = 200;
        const safetyMargin = 8;

        let left = menuAlign === 'end' ? rect.right - menuWidth : rect.left;
        left = Math.min(Math.max(left, safetyMargin), window.innerWidth - menuWidth - safetyMargin);

        // Real height once rendered; a conservative estimate before the first paint.
        const menuHeight = menuRef.current?.offsetHeight || (36 + locales.length * 36);
        const fitsBelow = rect.bottom + menuHeight + safetyMargin <= window.innerHeight;
        const top = fitsBelow
            ? rect.bottom + 6
            : Math.max(safetyMargin, rect.top - menuHeight - 6);

        setPosition({ top, left, width: menuWidth });
    };

    useLayoutEffect(() => {
        if (open) updatePosition();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    useEffect(() => {
        if (!open) return;
        function handleOutside(e) {
            if (buttonRef.current?.contains(e.target)) return;
            if (menuRef.current?.contains(e.target)) return;
            setOpen(false);
        }
        function handleReposition() {
            updatePosition();
        }
        document.addEventListener('mousedown', handleOutside);
        window.addEventListener('scroll', handleReposition, true);
        window.addEventListener('resize', handleReposition);
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            window.removeEventListener('scroll', handleReposition, true);
            window.removeEventListener('resize', handleReposition);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    return (
        <div style={{ position: 'relative', display: 'inline-block' }}>
            <button
                ref={buttonRef}
                type="button"
                onClick={() => setOpen(v => !v)}
                className={buttonClassName}
                aria-label={t('common.language.label', { name: current.nativeName })}
                title={t('common.language.label', { name: current.nativeName })}
                style={iconOnly ? {
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: dashboard.searchBg,
                    border: 'none',
                    borderRadius: '999px',
                    width: '32px',
                    height: '32px',
                    cursor: 'pointer',
                    color: dashboard.searchText,
                } : {
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: dashboard.searchBg,
                    border: 'none',
                    borderRadius: '999px',
                    padding: '7px 12px',
                    cursor: 'pointer',
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '13px',
                    fontWeight: 500,
                    color: dashboard.searchText,
                }}
            >
                <Languages size={14} color={dashboard.searchText} />
                {!iconOnly && (
                    <>
                        <span>{current.nativeName}</span>
                        <ChevronDown size={12} color={dashboard.searchText} style={{
                            opacity: 0.7,
                            transform: open ? 'rotate(180deg)' : 'none',
                            transition: 'transform 0.18s',
                        }} />
                    </>
                )}
            </button>

            {open && createPortal(
                <div
                    ref={menuRef}
                    style={{
                        position: 'fixed',
                        top: position.top,
                        left: position.left,
                        width: position.width,
                        background: '#FFFFFF',
                        borderRadius: '14px',
                        boxShadow: dashboard.menuShadow,
                        border: `1px solid ${brand.border}`,
                        overflow: 'hidden',
                        zIndex: 10000,
                        padding: '6px',
                    }}
                >
                    <div style={{
                        padding: '8px 10px 6px',
                        fontFamily: 'Inter, sans-serif',
                        fontWeight: 700,
                        fontSize: '10.5px',
                        letterSpacing: '0.06em',
                        textTransform: 'uppercase',
                        color: dashboard.placeholderText,
                    }}>
                        {t('common.language.choose')}
                    </div>
                    {locales.map(l => {
                        const isSelected = l.code === locale;
                        return (
                            <button
                                key={l.code}
                                type="button"
                                onClick={() => { setOpen(false); setLocale(l.code); }}
                                aria-label={`${l.nativeName} (${l.englishName})`}
                                style={{
                                    width: '100%',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '10px',
                                    background: isSelected ? dashboard.sidebarActiveBg : 'transparent',
                                    border: 'none',
                                    borderRadius: '10px',
                                    padding: '9px 10px',
                                    cursor: 'pointer',
                                    textAlign: 'left',
                                    transition: 'background 0.12s',
                                }}
                                onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = dashboard.sidebarBg; }}
                                onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'transparent'; }}
                            >
                                <span style={{
                                    flex: 1,
                                    minWidth: 0,
                                    fontFamily: 'Manrope, sans-serif',
                                    fontWeight: isSelected ? 600 : 500,
                                    fontSize: '13.5px',
                                    color: dashboard.sectionTitle,
                                }}>
                                    {l.nativeName}
                                </span>
                                {isSelected && <Check size={15} color={brand.accent} strokeWidth={2.5} />}
                            </button>
                        );
                    })}
                </div>,
                document.body
            )}
        </div>
    );
}
