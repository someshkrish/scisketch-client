import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';
import { useOrganization } from '@/features/organization';
import { useI18n } from '@/features/i18n';
import { useCommandPalette } from './CommandPaletteContext';
import { buildCommands, filterCommands } from './commands';

/**
 * ⌘K-style action search -- Create Illustration/Poster/Graph, Account Settings, Reset
 * Password, Join an Organization, Storage/Organization/Plan & Billing (the last three
 * only for an OWNER/ADMIN, see commands.js), Help Center. Pure navigation: every command
 * just routes to a page that already exists, nothing here calls an API directly.
 */
export default function CommandPalette() {
    const { open, closePalette } = useCommandPalette();
    const { canManageOrg } = useOrganization();
    const { t } = useI18n();
    const navigate = useNavigate();
    const [query, setQuery] = useState('');
    const [activeIndex, setActiveIndex] = useState(0);
    const inputRef = useRef(null);

    const commands = useMemo(() => buildCommands({ canManageOrg, t }), [canManageOrg, t]);
    const results = useMemo(() => filterCommands(commands, query), [commands, query]);

    useEffect(() => {
        if (!open) return;
        setQuery('');
        setActiveIndex(0);
        const raf = requestAnimationFrame(() => inputRef.current?.focus());
        return () => cancelAnimationFrame(raf);
    }, [open]);

    useEffect(() => {
        setActiveIndex(0);
    }, [query]);

    const runCommand = async (cmd) => {
        closePalette();
        if (cmd.run) {
            try {
                await cmd.run(navigate);
            } catch (err) {
                console.error('Command failed:', err);
                alert(t('commandPalette.actionFailed'));
            }
            return;
        }
        navigate(cmd.path);
    };

    useEffect(() => {
        if (!open) return;
        function handleKeyDown(e) {
            if (e.key === 'Escape') {
                closePalette();
                return;
            }
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((i) => Math.min(i + 1, results.length - 1));
                return;
            }
            if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) => Math.max(i - 1, 0));
                return;
            }
            if (e.key === 'Enter') {
                e.preventDefault();
                if (results[activeIndex]) runCommand(results[activeIndex]);
            }
        }
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, results, activeIndex]);

    if (!open) return null;

    // Group by `group`, preserving first-seen order, so results render as labeled
    // sections (Create / Settings) rather than one flat list.
    const groups = [];
    for (const cmd of results) {
        let group = groups.find((g) => g.name === cmd.group);
        if (!group) {
            group = { name: cmd.group, items: [] };
            groups.push(group);
        }
        group.items.push(cmd);
    }

    let flatIndex = -1;

    return createPortal(
        <div
            onClick={closePalette}
            style={{
                position: 'fixed', inset: 0, zIndex: 10000,
                background: 'rgba(15, 23, 20, 0.35)',
                display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
                paddingTop: '14vh',
            }}
        >
            <div
                onClick={(e) => e.stopPropagation()}
                style={{
                    width: '560px', maxWidth: '92vw', maxHeight: '60vh',
                    background: '#fff', borderRadius: '16px',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.25)',
                    display: 'flex', flexDirection: 'column', overflow: 'hidden',
                }}
            >
                <div style={{
                    display: 'flex', alignItems: 'center', gap: '10px',
                    padding: '14px 18px', borderBottom: `1px solid ${brand.border}`, flexShrink: 0,
                }}>
                    <Search size={16} color={dashboard.sidebarInactiveText} />
                    <input
                        ref={inputRef}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={t('commandPalette.searchPlaceholder')}
                        style={{
                            flex: 1, border: 'none', outline: 'none', background: 'none',
                            fontFamily: 'Inter, sans-serif', fontSize: '14px', color: brand.primary,
                        }}
                    />
                    <kbd style={{
                        fontSize: '11px', color: dashboard.sidebarInactiveText,
                        border: `1px solid ${brand.border}`, borderRadius: '4px', padding: '2px 6px',
                    }}>
                        Esc
                    </kbd>
                </div>

                <div style={{ overflowY: 'auto', padding: '8px' }}>
                    {results.length === 0 && (
                        <div style={{
                            padding: '28px 12px', textAlign: 'center',
                            fontFamily: 'Inter, sans-serif', fontSize: '13px', color: dashboard.sectionSubtitle,
                        }}>
                            {t('commandPalette.noResults')}
                        </div>
                    )}
                    {groups.map((group) => (
                        <div key={group.name} style={{ marginBottom: '6px' }}>
                            <div style={{
                                padding: '8px 10px 4px',
                                fontFamily: 'Inter, sans-serif', fontWeight: 700, fontSize: '10.5px',
                                letterSpacing: '0.06em', textTransform: 'uppercase', color: dashboard.placeholderText,
                            }}>
                                {group.name}
                            </div>
                            {group.items.map((cmd) => {
                                flatIndex += 1;
                                const isActive = flatIndex === activeIndex;
                                const Icon = cmd.icon;
                                return (
                                    <button
                                        key={cmd.id}
                                        type="button"
                                        onMouseEnter={() => setActiveIndex(flatIndex)}
                                        onClick={() => runCommand(cmd)}
                                        style={{
                                            width: '100%', display: 'flex', alignItems: 'center', gap: '10px',
                                            padding: '9px 10px', borderRadius: '8px', border: 'none', cursor: 'pointer',
                                            background: isActive ? dashboard.sidebarActiveBg : 'transparent',
                                            fontFamily: 'Inter, sans-serif', fontSize: '13.5px', color: brand.primary,
                                            textAlign: 'left',
                                        }}
                                    >
                                        {Icon && <Icon size={15} color={brand.primary} />}
                                        {cmd.label}
                                    </button>
                                );
                            })}
                        </div>
                    ))}
                </div>
            </div>
        </div>,
        document.body
    );
}
