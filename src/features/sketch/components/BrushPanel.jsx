import React, { useMemo, useState } from 'react';
import { BiologicalBrushes } from '@/utils/brushUtils';
import { useI18n } from '@/features/i18n';

const svgContext = require.context('./Assets/Assets', true, /\.svg$/);
const allSvgs = {};
svgContext.keys().forEach((key) => { allSvgs[key] = svgContext(key); });

// ── Design tokens ─────────────────────────────────────────────────────────────
const BLUE = '#2563EB';
const BLUE_BG = '#DBEAFE';
const BLUE_TEXT = '#1D4ED8';

// Close icon
const CloseIcon = () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M6 6l12 12M18 6L6 18" />
    </svg>
);

// Search icon
const SearchIcon = () => (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="1.9" strokeLinecap="round">
        <circle cx="11" cy="11" r="6.5" />
        <path d="M16 16l4 4" />
    </svg>
);

// Star icon
const StarIcon = ({ filled }) => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill={filled ? '#F59E0B' : 'none'} stroke={filled ? '#F59E0B' : '#94A3B8'} strokeWidth="1.8">
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
);

// Brush stroke SVG previews
const BrushPreviewSVG = ({ brush }) => {
    if (brush.iconSearch) return null; // will use img fallback
    if (brush.isLineFigure) {
        return (
            <svg width="90" height="34" viewBox="0 0 90 34" fill="none">
                <path d="M8 17h62" stroke="#0F172A" strokeWidth="2.6" strokeLinecap="round" />
                <path d="M70 10l10 7-10 7" fill="#0F172A" />
            </svg>
        );
    }
    // Generic wavy line
    return (
        <svg width="90" height="34" viewBox="0 0 90 34" fill="none">
            <path d="M4 24c14-18 30 6 42-8s28 6 40-4" stroke="#0F172A" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
    );
};

export const BrushPanel = ({
    isOpen,
    isClosing = false,
    selectedBrush,
    onSelectBrush,
    selectedBrushNodeId,
    onDeleteNode,
    onClose,
    activeSlide,
    onUpdateNodeProperties,
    pinnedBrushIds = [],
    onTogglePinnedBrush
}) => {
    const { t } = useI18n();
    const [searchTerm, setSearchTerm] = useState('');
    const [activeTab, setActiveTab] = useState('All');

    const selectedNode = activeSlide?.sceneGraph?.nodes?.[selectedBrushNodeId];
    const isNodeSelected = !!selectedNode;
    const nodeProps = selectedNode?.properties || {};

    const handleUpdateNodeProp = (key, value) => {
        if (selectedBrushNodeId && onUpdateNodeProperties) {
            onUpdateNodeProperties(selectedBrushNodeId, { [key]: value });
        }
    };

    const getBrushIconSrc = (searchName) => {
        for (const [key, value] of Object.entries(allSvgs)) {
            if (key.includes(searchName)) return value;
        }
        return null;
    };

    const quickTabs = ['All', 'Membrane', 'Texture', 'Gradient', 'Sketch'];
    const inferCategory = (brush) => {
        if (brush.isLineFigure) return 'Sketch';
        const n = brush.name.toLowerCase();
        if (n.includes('gradient') || n.includes('fade')) return 'Gradient';
        if (n.includes('membrane') || n.includes('bilayer') || n.includes('outline')) return 'Membrane';
        if (n.includes('dot') || n.includes('stipple') || n.includes('texture')) return 'Texture';
        return 'Sketch';
    };

    const filteredBrushes = useMemo(() => {
        const filtered = BiologicalBrushes.filter((brush) => {
            const category = inferCategory(brush);
            const isPinned = pinnedBrushIds.includes(brush.id);
            if (activeTab === 'Pinned') {
                return isPinned && (!searchTerm || brush.name.toLowerCase().includes(searchTerm.toLowerCase()));
            }
            const tabMatch = activeTab === 'All' || category === activeTab;
            const searchMatch = !searchTerm || brush.name.toLowerCase().includes(searchTerm.toLowerCase());
            return tabMatch && searchMatch;
        });

        if (activeTab !== 'Pinned') {
            return filtered.sort((a, b) => {
                const aPinned = pinnedBrushIds.includes(a.id);
                const bPinned = pinnedBrushIds.includes(b.id);
                if (aPinned && !bPinned) return -1;
                if (!aPinned && bPinned) return 1;
                return 0;
            });
        }
        return filtered;
    }, [activeTab, searchTerm, pinnedBrushIds]);

    if (!isOpen) return null;

    return (
        <>
            <div
                className={isClosing ? 'panel-pop-out pointer-events-none' : 'panel-pop-in'}
                style={{
                    position: 'absolute',
                    left: 80,
                    top: '50%',
                    zIndex: 30,
                    transform: 'translateY(-50%)',
                    width: 640,
                    maxHeight: '82vh',
                    display: 'flex',
                    flexDirection: 'column',
                    background: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: 18,
                    boxShadow: '0 2px 8px rgba(15,23,42,.06), 0 16px 48px -16px rgba(15,23,42,.18)',
                    overflow: 'hidden',
                    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', system-ui, sans-serif",
                }}
            >
                {/* ── Header ── */}
                <div style={{ padding: '18px 20px 0', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                    <div>
                        <div style={{ fontSize: 15, fontWeight: 620, letterSpacing: '-0.01em', color: '#0F172A' }}>
                            {t('sketch.brushPanel.title')}
                        </div>
                        <div style={{ fontSize: 12, color: '#64748B', marginTop: 3 }}>
                            {t('sketch.brushPanel.subtitle')}
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        style={{
                            width: 28, height: 28, border: 'none',
                            background: '#F1F5F9', borderRadius: 9,
                            color: '#475569', display: 'flex',
                            alignItems: 'center', justifyContent: 'center',
                            cursor: 'pointer', flexShrink: 0,
                            transition: 'background 0.15s ease',
                        }}
                        onMouseEnter={e => { e.currentTarget.style.background = '#E2E8F0'; e.currentTarget.style.color = '#0F172A'; }}
                        onMouseLeave={e => { e.currentTarget.style.background = '#F1F5F9'; e.currentTarget.style.color = '#475569'; }}
                    >
                        <CloseIcon />
                    </button>
                </div>

                {/* ── Search ── */}
                <div style={{ padding: '16px 20px 0' }}>
                    <div style={{
                        height: 38,
                        display: 'flex', alignItems: 'center', gap: 9,
                        padding: '0 12px',
                        background: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                        borderRadius: 10,
                    }}>
                        <SearchIcon />
                        <input
                            type="text"
                            placeholder={t('sketch.brushPanel.searchPlaceholder', { count: BiologicalBrushes.length })}
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            style={{
                                flex: 1, border: 'none', outline: 'none',
                                background: 'transparent', fontSize: 12.5,
                                color: searchTerm ? '#0F172A' : '#94A3B8',
                            }}
                        />
                        {searchTerm && (
                            <button
                                onClick={() => setSearchTerm('')}
                                style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#94A3B8', display: 'flex' }}
                            >
                                <CloseIcon />
                            </button>
                        )}
                    </div>
                </div>

                {/* ── Filter tabs ── */}
                <div style={{ padding: '14px 20px 0', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {/* Pinned star */}
                    <button
                        onClick={() => setActiveTab(activeTab === 'Pinned' ? 'All' : 'Pinned')}
                        title={t('sketch.brushPanel.showPinnedOnly')}
                        style={{
                            height: 28, padding: '0 10px',
                            border: 'none',
                            background: activeTab === 'Pinned' ? '#FEF3C7' : 'transparent',
                            borderRadius: 9,
                            display: 'flex', alignItems: 'center',
                            cursor: 'pointer',
                            transition: 'background 0.15s ease',
                        }}
                    >
                        <StarIcon filled={activeTab === 'Pinned'} />
                    </button>
                    {quickTabs.map(tab => {
                        const active = activeTab === tab;
                        return (
                            <button
                                key={tab}
                                onClick={() => setActiveTab(tab)}
                                style={{
                                    height: 28, padding: '0 12px',
                                    border: 'none',
                                    background: active ? BLUE_BG : 'transparent',
                                    color: active ? BLUE_TEXT : '#64748B',
                                    borderRadius: 9,
                                    fontSize: 12, fontWeight: active ? 560 : 520,
                                    cursor: 'pointer',
                                    transition: 'background 0.15s ease, color 0.15s ease',
                                }}
                                onMouseEnter={e => { if (!active) { e.currentTarget.style.background = '#F1F5F9'; e.currentTarget.style.color = '#0F172A'; } }}
                                onMouseLeave={e => { if (!active) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#64748B'; } }}
                            >
                                {tab}
                            </button>
                        );
                    })}
                </div>

                {/* ── Brush Grid ── */}
                <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px 20px' }}>
                    {filteredBrushes.length === 0 ? (
                        <div style={{ textAlign: 'center', color: '#94A3B8', fontSize: 12.5, paddingTop: 32 }}>
                            {t('sketch.brushPanel.noBrushesFound')}
                        </div>
                    ) : (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
                            {filteredBrushes.map(brush => {
                                const iconSrc = getBrushIconSrc(brush.iconSearch);
                                const isSelected = selectedBrush?.id === brush.id;
                                const isPinned = pinnedBrushIds.includes(brush.id);
                                const category = inferCategory(brush);

                                return (
                                    <div
                                        key={brush.id}
                                        onClick={() => {
                                            if (selectedBrushNodeId && onUpdateNodeProperties) {
                                                onUpdateNodeProperties(selectedBrushNodeId, {
                                                    iconUrl: iconSrc,
                                                    iconWidth: brush.iconWidth || 30,
                                                    iconHeight: brush.iconHeight || 30,
                                                });
                                            } else {
                                                onSelectBrush({
                                                    ...brush,
                                                    iconUrl: iconSrc,
                                                    drawMode: selectedBrush?.id === brush.id
                                                        ? (selectedBrush.drawMode || brush.drawMode || 'freehand')
                                                        : (brush.drawMode || 'freehand'),
                                                    shapeType: selectedBrush?.id === brush.id
                                                        ? (selectedBrush.shapeType || brush.shapeType || 'circle')
                                                        : (brush.shapeType || 'circle'),
                                                    lineStyle: selectedBrush?.id === brush.id
                                                        ? (selectedBrush.lineStyle || brush.lineStyle || 'single')
                                                        : (brush.lineStyle || 'single'),
                                                    variant: selectedBrush?.id === brush.id
                                                        ? (selectedBrush.variant || brush.variant || 'brush')
                                                        : (brush.variant || 'brush'),
                                                    strokeColor: selectedBrush?.id === brush.id
                                                        ? (selectedBrush.strokeColor || brush.strokeColor || '#334155')
                                                        : (brush.strokeColor || '#334155'),
                                                    category,
                                                });
                                            }
                                        }}
                                        style={{
                                            border: isSelected ? '1.5px solid #2563EB' : '1px solid #E2E8F0',
                                            borderRadius: 12,
                                            background: '#FFFFFF',
                                            boxShadow: isSelected ? '0 0 0 3px #DBEAFE' : 'none',
                                            overflow: 'hidden',
                                            cursor: 'pointer',
                                            position: 'relative',
                                            transition: 'border-color 0.16s ease, box-shadow 0.16s ease, transform 0.16s ease',
                                        }}
                                        onMouseEnter={e => {
                                            if (!isSelected) {
                                                e.currentTarget.style.borderColor = '#CBD5E1';
                                                e.currentTarget.style.boxShadow = '0 2px 8px rgba(15,23,42,.06)';
                                                e.currentTarget.style.transform = 'translateY(-1px)';
                                            }
                                        }}
                                        onMouseLeave={e => {
                                            if (!isSelected) {
                                                e.currentTarget.style.borderColor = '#E2E8F0';
                                                e.currentTarget.style.boxShadow = 'none';
                                                e.currentTarget.style.transform = 'translateY(0)';
                                            }
                                        }}
                                    >
                                        {/* Preview area */}
                                        <div style={{
                                            height: 76, background: '#F8FAFC',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            position: 'relative',
                                        }}>
                                            {iconSrc ? (
                                                <img src={iconSrc} alt={brush.name} style={{ maxHeight: 52, maxWidth: '85%', objectFit: 'contain' }} />
                                            ) : (
                                                <BrushPreviewSVG brush={brush} />
                                            )}

                                            {/* Pin button */}
                                            <button
                                                onClick={e => {
                                                    e.stopPropagation();
                                                    onTogglePinnedBrush?.(brush.id);
                                                }}
                                                style={{
                                                    position: 'absolute', top: 4, right: 4,
                                                    width: 20, height: 20,
                                                    border: 'none', borderRadius: 5,
                                                    background: isPinned ? '#FEF3C7' : 'rgba(255,255,255,0.9)',
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                    cursor: 'pointer',
                                                    opacity: isPinned ? 1 : 0,
                                                    transition: 'opacity 0.15s ease',
                                                }}
                                                className="pin-btn"
                                                title={isPinned ? t('sketch.brushPanel.unpin') : t('sketch.brushPanel.pin')}
                                            >
                                                <StarIcon filled={isPinned} />
                                            </button>
                                        </div>

                                        {/* Label */}
                                        <div style={{ padding: '8px 10px 9px', borderTop: '1px solid #F1F5F9' }}>
                                            <div style={{ fontSize: 12, fontWeight: 560, color: '#0F172A' }}>
                                                {brush.name}
                                            </div>
                                            <div style={{ fontSize: 10.5, color: '#94A3B8', marginTop: 1 }}>
                                                {category}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* ── Options section for selected brush ── */}
                {selectedBrush && (
                    <div style={{
                        borderTop: '1px solid #F1F5F9',
                        background: '#F8FAFC',
                        padding: '12px 20px',
                    }}>
                        {/* Color (Line Figure) */}
                        {selectedBrush.isLineFigure && (
                            <div style={{ marginBottom: 10 }}>
                                <div style={{ fontSize: 11, fontWeight: 620, letterSpacing: '.05em', textTransform: 'uppercase', color: '#64748B', marginBottom: 7 }}>
                                    {t('editPanel.textPanel.color')}
                                </div>
                                <div style={{
                                    height: 36, display: 'flex', alignItems: 'center', gap: 8,
                                    padding: '0 10px',
                                    background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10,
                                }}>
                                    <input
                                        type="color"
                                        value={selectedBrush.strokeColor || '#334155'}
                                        onChange={e => onSelectBrush({ ...selectedBrush, strokeColor: e.target.value })}
                                        style={{ width: 22, height: 22, borderRadius: 5, border: '1px solid #E2E8F0', cursor: 'pointer', padding: 1 }}
                                    />
                                    <input
                                        type="text"
                                        value={selectedBrush.strokeColor || '#334155'}
                                        onChange={e => onSelectBrush({ ...selectedBrush, strokeColor: e.target.value })}
                                        style={{ flex: 1, border: 'none', outline: 'none', background: 'transparent', fontSize: 12, fontFamily: 'monospace', textTransform: 'uppercase' }}
                                    />
                                </div>
                            </div>
                        )}

                        {/* Drawing mode */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <span style={{ fontSize: 11.5, color: '#64748B' }}>{t('sketch.brushPanel.mode')}</span>
                                    <div style={{ display: 'flex', gap: 2, padding: 2, background: '#E2E8F0', borderRadius: 8 }}>
                                        {['freehand', 'shape'].map(mode => {
                                            const active = (selectedBrush.drawMode || 'freehand') === mode;
                                            return (
                                                <button
                                                    key={mode}
                                                    onClick={() => onSelectBrush({ ...selectedBrush, drawMode: mode })}
                                                    style={{
                                                        height: 24, padding: '0 10px',
                                                        border: 'none', borderRadius: 6,
                                                        background: active ? '#FFFFFF' : 'transparent',
                                                        color: active ? '#0F172A' : '#64748B',
                                                        fontSize: 11.5, fontWeight: active ? 560 : 520,
                                                        cursor: 'pointer',
                                                        boxShadow: active ? '0 1px 3px rgba(15,23,42,.08)' : 'none',
                                                        textTransform: 'capitalize',
                                                    }}
                                                >
                                                    {mode === 'freehand' ? t('sketch.brushPanel.modeFreehand') : t('sketch.brushPanel.modeShape')}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                            {/* Use brush primary button */}
                            <button
                                style={{
                                    height: 32, padding: '0 14px',
                                    background: BLUE, border: 'none', borderRadius: 10,
                                    color: '#FFFFFF', fontSize: 12.5, fontWeight: 560,
                                    cursor: 'pointer',
                                    boxShadow: '0 2px 8px rgba(37,99,235,.24)',
                                    transition: 'background 0.15s ease',
                                }}
                                onMouseEnter={e => { e.currentTarget.style.background = '#1D4ED8'; }}
                                onMouseLeave={e => { e.currentTarget.style.background = BLUE; }}
                            >
                                {t('sketch.brushPanel.useBrush')}
                            </button>
                        </div>

                        {/* Delete selected stroke */}
                        {selectedBrushNodeId && (
                            <button
                                onClick={() => onDeleteNode(selectedBrushNodeId)}
                                style={{
                                    marginTop: 10, width: '100%', height: 32,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                                    border: '1px solid #FECACA', borderRadius: 10,
                                    background: '#FFFFFF', color: '#EF4444',
                                    fontSize: 12, fontWeight: 560, cursor: 'pointer',
                                    transition: 'background 0.15s ease',
                                }}
                                onMouseEnter={e => { e.currentTarget.style.background = '#FEF2F2'; }}
                                onMouseLeave={e => { e.currentTarget.style.background = '#FFFFFF'; }}
                            >
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                </svg>
                                {t('sketch.brushPanel.deleteSelectedStroke')}
                            </button>
                        )}
                    </div>
                )}

                {/* ── Status bar ── */}
                <div style={{
                    borderTop: '1px solid #F1F5F9',
                    background: '#FFFFFF',
                    padding: '8px 20px',
                    fontSize: 11,
                    color: '#64748B',
                    fontStyle: 'italic',
                }}>
                    {selectedBrush
                        ? t('sketch.brushPanel.brushActive', { name: selectedBrush.name })
                        : t('sketch.brushPanel.selectBrushHint')}
                </div>
            </div>

            <style>{`
                .pin-btn { opacity: 0; }
                div:hover > div > .pin-btn { opacity: 1; }

                .panel-pop-in {
                    animation: panelPopIn 260ms cubic-bezier(0.22, 1, 0.36, 1);
                    transform-origin: left center;
                }
                @keyframes panelPopIn {
                    0% { opacity: 0; transform: translateY(-50%) translateX(-12px) scale(0.985); }
                    100% { opacity: 1; transform: translateY(-50%) translateX(0) scale(1); }
                }
                .panel-pop-out {
                    animation: panelPopOut 200ms cubic-bezier(0.4, 0, 1, 1) forwards;
                }
                @keyframes panelPopOut {
                    0% { opacity: 1; transform: translateY(-50%) translateX(0) scale(1); }
                    100% { opacity: 0; transform: translateY(-50%) translateX(-12px) scale(0.985); }
                }
            `}</style>
        </>
    );
};

export default BrushPanel;
