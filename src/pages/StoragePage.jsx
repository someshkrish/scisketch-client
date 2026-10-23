import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PenTool, Table2, BarChart2, Dna, FileText, Database, ShieldAlert, Bookmark } from 'lucide-react';
import { dashboard, brand } from '@/theme/colors';
import { getStorageUsage } from '@/services';
import { useOrganization } from '@/features/organization';
import { useI18n } from '@/features/i18n';

// The bar is a single continuous fill now (no per-category hue), so identity here is
// encoded by status — zero / active / primary — rather than a categorical palette.
// Fixed order still matters for consistent list position between renders. `labelKey`/
// `descriptionKey` are resolved via t() at render time (StorageBar/StorageLegend each
// call useI18n() themselves) rather than stored as plain strings here.
const CATEGORY_META = {
    SKETCH: { labelKey: 'storage.category.sketches.label', descriptionKey: 'storage.category.sketches.description', Icon: PenTool },
    DATASET: { labelKey: 'storage.category.datasets.label', descriptionKey: 'storage.category.datasets.description', Icon: Table2 },
    GRAPH: { labelKey: 'storage.category.graphImages.label', descriptionKey: 'storage.category.graphImages.description', Icon: BarChart2 },
    PROTEIN: { labelKey: 'storage.category.proteinRenders.label', descriptionKey: 'storage.category.proteinRenders.description', Icon: Dna },
    UPLOAD: { labelKey: 'storage.category.otherUploads.label', descriptionKey: 'storage.category.otherUploads.description', Icon: FileText },
    REVISION: { labelKey: 'storage.category.revisions.label', descriptionKey: 'storage.category.revisions.description', Icon: Bookmark },
    NOTE_FILE: { labelKey: 'storage.category.noteFiles.label', descriptionKey: 'storage.category.noteFiles.description', Icon: FileText },
};
const FALLBACK_META = { labelKey: 'storage.category.other.label', descriptionKey: null, Icon: FileText };
const STORAGE_GRADIENT = 'linear-gradient(90deg, rgba(45,74,62,0.95) 0%, rgba(47,143,106,0.88) 55%, rgba(111,207,151,0.8) 100%)';

function formatSize(mb) {
    if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
    if (mb < 1) return `${(mb * 1024).toFixed(1)} KB`;
    return `${mb.toFixed(1)} MB`;
}

// Single bar spanning the whole rectangle — the entire width IS the storage consumed,
// so there is no "free space" segment to reserve room for.
//
// `main`'s scroll container sets `overflowY: auto` without an explicit `overflowX` —
// per the CSS spec that silently promotes overflow-x to `auto` too, so anything
// positioned past main's own edges (not just the card's) gets clipped there instead
// of rendering. A portal into document.body with viewport-fixed coordinates sidesteps
// that ancestor entirely — the tooltip is always centered directly on the cursor.
function StorageBar({ categories, totalMb }) {
    const { t } = useI18n();
    const [hovered, setHovered] = useState(null);
    const [hoverPos, setHoverPos] = useState({ x: 0, top: 0 });
    const containerRef = useRef(null);

    const segments = categories.filter(({ sizeMb }) => sizeMb > 0);

    let cumulative = 0;
    const positioned = segments.map(({ category, sizeMb }) => {
        const share = totalMb > 0 ? (sizeMb / totalMb) * 100 : 0;
        cumulative += share;
        return { category, sizeMb, share };
    });

    const trackPointer = (category, e) => {
        if (hovered !== category) setHovered(category);
        const rect = containerRef.current?.getBoundingClientRect();
        if (rect) setHoverPos({ x: e.clientX, top: rect.top });
    };

    const hoveredEntry = positioned.find(p => p.category === hovered);

    return (
        <div ref={containerRef} style={{ position: 'relative' }}>
            <div style={{
                position: 'relative',
                width: '100%',
                height: '14px',
                borderRadius: '999px',
                background: STORAGE_GRADIENT,
                overflow: 'hidden',
            }}>
                {/* Transparent hit-test strips over the continuous gradient — no limit
                    exists yet, so the fill always spans 100%; these just carry per-category
                    hover so the tooltip still knows which slice of the bar is under the cursor. */}
                <div style={{ position: 'absolute', inset: 0, display: 'flex' }}>
                    {positioned.map(({ category, share }) => (
                        <div
                            key={category}
                            onMouseEnter={(e) => trackPointer(category, e)}
                            onMouseMove={(e) => trackPointer(category, e)}
                            onMouseLeave={() => setHovered(null)}
                            style={{
                                width: `${share}%`,
                                height: '100%',
                                background: hovered === category ? 'rgba(255,255,255,0.12)' : 'transparent',
                                transition: 'background 0.15s ease',
                            }}
                        />
                    ))}
                </div>
            </div>

            {hovered && hoveredEntry && createPortal(
                (() => {
                    const { labelKey } = CATEGORY_META[hovered] || FALLBACK_META;
                    const label = t(labelKey);
                    return (
                        <div
                            role="tooltip"
                            style={{
                                position: 'fixed',
                                left: `${hoverPos.x}px`,
                                top: `${hoverPos.top - 10}px`,
                                transform: 'translate(-50%, -100%)',
                                animation: 'storageTooltipIn 0.15s ease-out',
                                pointerEvents: 'none',
                                display: 'flex',
                                alignItems: 'baseline',
                                background: '#181D1A',
                                color: '#FFFFFF',
                                fontFamily: 'Inter, sans-serif',
                                fontSize: '11.5px',
                                whiteSpace: 'nowrap',
                                padding: '6px 10px',
                                borderRadius: '8px',
                                boxShadow: '0 6px 16px rgba(24,29,26,0.22)',
                                zIndex: 1000,
                            }}
                        >
                            <span style={{ fontWeight: 600 }}>{label}</span>
                            <span style={{
                                opacity: 0.65,
                                marginLeft: '6px',
                                fontVariantNumeric: 'tabular-nums',
                            }}>
                                {formatSize(hoveredEntry.sizeMb)}
                            </span>
                            <div style={{
                                position: 'absolute',
                                top: '100%',
                                left: '50%',
                                transform: 'translateX(-50%)',
                                width: 0,
                                height: 0,
                                borderLeft: '5px solid transparent',
                                borderRight: '5px solid transparent',
                                borderTop: '5px solid #181D1A',
                            }} />
                        </div>
                    );
                })(),
                document.body
            )}
        </div>
    );
}

// Icon badge + title/description pair, in the spirit of a status list rather than a
// categorical legend: zero-size rows read as disabled, the single largest nonzero
// category is called out as "Primary consumer", everything else sits in between.
function StorageLegend({ categories }) {
    const { t } = useI18n();
    const maxSizeMb = Math.max(0, ...categories.map(c => c.sizeMb));

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginTop: '28px' }}>
            <span style={{
                fontFamily: 'Inter, sans-serif',
                fontWeight: 700,
                fontSize: '11px',
                letterSpacing: '0.07em',
                textTransform: 'uppercase',
                color: dashboard.placeholderText,
                marginBottom: '12px',
            }}>
                {t('storage.detailedInventory')}
            </span>

            {categories.map(({ category, sizeMb }) => {
                const { labelKey, descriptionKey, Icon } = CATEGORY_META[category] || FALLBACK_META;
                const label = t(labelKey);
                const description = descriptionKey ? t(descriptionKey) : '';
                const isZero = sizeMb <= 0;
                const isPrimary = !isZero && sizeMb === maxSizeMb;

                const badgeBg = isPrimary ? brand.primary : isZero ? dashboard.cardPreviewBg : 'rgba(47,143,106,0.12)';
                const iconColor = isPrimary ? '#FFFFFF' : isZero ? dashboard.emptyIcon : brand.accent;
                const titleColor = isZero ? dashboard.placeholderText : dashboard.sectionTitle;
                const valueColor = isPrimary ? brand.accent : isZero ? dashboard.placeholderText : dashboard.sectionTitle;

                return (
                    <div key={category} style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '16px',
                        padding: isPrimary ? '12px 14px' : '12px 4px',
                        borderRadius: '12px',
                        background: isPrimary ? 'rgba(47,143,106,0.08)' : 'transparent',
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: 0 }}>
                            <div style={{
                                width: '36px',
                                height: '36px',
                                borderRadius: '10px',
                                background: badgeBg,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                            }}>
                                <Icon size={17} color={iconColor} strokeWidth={2} />
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span style={{
                                        fontFamily: 'Inter, sans-serif',
                                        fontWeight: 600,
                                        fontSize: '14px',
                                        color: titleColor,
                                        whiteSpace: 'nowrap',
                                    }}>
                                        {label}
                                    </span>
                                    {isPrimary && (
                                        <span style={{
                                            fontFamily: 'Inter, sans-serif',
                                            fontWeight: 700,
                                            fontSize: '9.5px',
                                            letterSpacing: '0.05em',
                                            textTransform: 'uppercase',
                                            color: brand.primary,
                                            background: 'rgba(47,143,106,0.16)',
                                            padding: '3px 8px',
                                            borderRadius: '999px',
                                            whiteSpace: 'nowrap',
                                        }}>
                                            {t('storage.primaryConsumer')}
                                        </span>
                                    )}
                                </div>
                                <span style={{
                                    fontFamily: 'Inter, sans-serif',
                                    fontWeight: 400,
                                    fontSize: '12px',
                                    color: dashboard.placeholderText,
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                }}>
                                    {description}
                                </span>
                            </div>
                        </div>
                        <span style={{
                            fontFamily: 'Manrope, sans-serif',
                            fontWeight: 700,
                            fontSize: '14px',
                            color: valueColor,
                            fontVariantNumeric: 'tabular-nums',
                            flexShrink: 0,
                        }}>
                            {formatSize(sizeMb)}
                        </span>
                    </div>
                );
            })}
        </div>
    );
}

function StorageSkeleton() {
    return (
        <div style={{
            background: '#FFFFFF',
            border: `1px solid ${dashboard.placeholderBorder}`,
            borderRadius: '16px',
            padding: '28px',
            width: '100%',
            boxSizing: 'border-box',
        }}>
            <div style={{
                width: '100%',
                height: '14px',
                borderRadius: '999px',
                background: dashboard.cardPreviewBg,
                animation: 'pulse 1.5s ease-in-out infinite',
            }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '22px' }}>
                {[...Array(5)].map((_, i) => (
                    <div key={`storage-skeleton-${i}`} style={{
                        width: '100%',
                        height: '14px',
                        borderRadius: '4px',
                        background: dashboard.cardPreviewBg,
                        animation: 'pulse 1.5s ease-in-out infinite',
                    }} />
                ))}
            </div>
            <style>{`@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }`}</style>
        </div>
    );
}

// Mirrors OrganizationSettingsPage's AccessDenied -- this page is gated the same
// way (OWNER/ADMIN only), just kept local since it's the only other place that needs it.
function AccessDenied() {
    const { t } = useI18n();
    return (
        <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center',
            background: '#fff', border: `1px solid ${dashboard.placeholderBorder}`, borderRadius: '16px',
            padding: '48px 32px', width: '100%',
        }}>
            <div style={{
                width: '44px', height: '44px', borderRadius: '12px', marginBottom: '16px',
                background: '#FEF2F2', display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
                <ShieldAlert size={20} color="#B91C1C" strokeWidth={1.9} />
            </div>
            <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '15px', color: dashboard.sectionTitle, marginBottom: '6px' }}>
                {t('storage.accessDenied.title')}
            </div>
            <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: dashboard.sectionSubtitle, maxWidth: '360px', lineHeight: 1.5 }}>
                {t('storage.accessDenied.message')}
            </div>
        </div>
    );
}

export default function StoragePage() {
    const { activeOrg, activeOrgId, canManageOrg, loading: orgLoading } = useOrganization();
    const { t } = useI18n();
    const orgName = activeOrg?.name ?? t('sharing.yourOrganization');

    const [usage, setUsage] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (orgLoading || !canManageOrg || !activeOrgId) return;
        let cancelled = false;
        setLoading(true);
        setError(null);
        getStorageUsage()
            .then(data => { if (!cancelled) setUsage(data); })
            .catch(err => { if (!cancelled) setError(err.message); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [orgLoading, canManageOrg, activeOrgId]);

    const totalMb = usage?.totalMb ?? 0;
    const categories = usage?.categories ?? [];

    if (!orgLoading && !canManageOrg) {
        return (
            <div style={{ flex: 1, minHeight: 0, paddingBottom: '48px', boxSizing: 'border-box', overflowY: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                <div style={{ width: '100%', maxWidth: '640px' }}>
                    <AccessDenied />
                </div>
            </div>
        );
    }

    return (
        <div style={{
            flex: 1,
            minHeight: 0,
            paddingBottom: '48px',
            boxSizing: 'border-box',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
        }}>
            <style>{`
                @keyframes storageTooltipIn {
                    from { opacity: 0; transform: translate(-50%, calc(-100% + 4px)); }
                    to { opacity: 1; transform: translate(-50%, -100%); }
                }
            `}</style>
                {/* Centered as one group within the leftover page space; the card below
                    fills this wrapper's width rather than sitting at a fixed small size. */}
                <div style={{ width: '100%', maxWidth: '640px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                        <Database size={20} color={dashboard.sectionTitle} strokeWidth={1.75} />
                        <h2 style={{
                            margin: 0,
                            fontFamily: 'Manrope, sans-serif',
                            fontWeight: 700,
                            fontSize: '18px',
                            color: dashboard.sectionTitle,
                            letterSpacing: '-0.01em',
                        }}>
                            {t('nav.storage')}
                        </h2>
                    </div>
                    <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: dashboard.sectionSubtitle, marginBottom: '8px' }}>
                        {t('storage.combinedUsage', { org: orgName })}
                    </div>

                    {!loading && !error && (
                        <div style={{
                            fontFamily: 'Manrope, sans-serif',
                            fontWeight: 600,
                            fontSize: '28px',
                            color: brand.primary,
                            fontVariantNumeric: 'proportional-nums',
                            margin: '8px 0 28px',
                        }}>
                            {formatSize(totalMb)} <span style={{
                                fontFamily: 'Inter, sans-serif',
                                fontWeight: 500,
                                fontSize: '14px',
                                color: dashboard.sectionSubtitle,
                            }}>{t('storage.used')}</span>
                        </div>
                    )}

                    {error && (
                        <div style={{
                            marginTop: '20px',
                            padding: '20px 24px',
                            borderRadius: '8px',
                            background: '#FEF2F2',
                            color: dashboard.menuDanger,
                            fontFamily: 'Inter, sans-serif',
                            fontSize: '13px',
                        }}>
                            {t('storage.loadError', { error })}
                        </div>
                    )}

                    {loading && !error && <StorageSkeleton />}

                    {!loading && !error && totalMb === 0 && (
                        <div style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '12px',
                            padding: '48px 24px',
                            background: dashboard.placeholderBg,
                            borderRadius: '12px',
                            border: `1px solid ${dashboard.placeholderBorder}`,
                        }}>
                            <Database size={32} color={dashboard.emptyIcon} strokeWidth={1.5} />
                            <p style={{
                                margin: 0,
                                fontFamily: 'Inter, sans-serif',
                                fontSize: '13px',
                                color: dashboard.placeholderText,
                                textAlign: 'center',
                                maxWidth: '360px',
                            }}>
                                {t('storage.noFilesYet', { org: orgName })}
                            </p>
                        </div>
                    )}

                    {!loading && !error && totalMb > 0 && (
                        <div style={{
                            background: '#FFFFFF',
                            border: `1px solid ${dashboard.placeholderBorder}`,
                            borderRadius: '16px',
                            padding: '28px',
                            width: '100%',
                            boxSizing: 'border-box',
                        }}>
                            <StorageBar categories={categories} totalMb={totalMb} />
                            <StorageLegend categories={categories} />
                        </div>
                    )}
                </div>
        </div>
    );
}
