import { Eye, Download } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';

export default function PosterCard({ poster, onDoubleClick }) {
    const { title, layout, category, views, downloads, styleType } = poster;

    // Renders the architectural poster panel divisions as shown in the blueprints
    const renderPosterGrid = () => {
        const isDark = styleType === 'landscape-1' || styleType === 'landscape-2';
        const panelColor = isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(45, 74, 62, 0.08)';
        const headerColor = isDark ? 'rgba(255, 255, 255, 0.3)' : 'rgba(45, 74, 62, 0.15)';

        if (layout === 'Landscape') {
            return (
                <div style={{
                    width: '85%',
                    height: '75%',
                    background: isDark ? brand.primary : '#ffffff',
                    border: '1.5px solid #E2E8F0',
                    borderRadius: '4px',
                    padding: '6px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '5px',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.05)'
                }}>
                    {/* Top title banner */}
                    <div style={{ height: '14%', background: headerColor, borderRadius: '2px', width: '100%' }} />

                    {/* Columns grid */}
                    <div style={{ display: 'flex', flex: 1, gap: '5px' }}>
                        {styleType === 'oslo' ? (
                            <>
                                {/* Large side pane + 2 columns */}
                                <div style={{ flex: '1.2', background: panelColor, borderRadius: '2px' }} />
                                <div style={{ flex: '2', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                    <div style={{ flex: 1, background: panelColor, borderRadius: '2px' }} />
                                    <div style={{ flex: 1, background: panelColor, borderRadius: '2px' }} />
                                </div>
                            </>
                        ) : (
                            <>
                                {/* 3 standard columns */}
                                <div style={{ flex: 1, background: panelColor, borderRadius: '2px' }} />
                                <div style={{ flex: 1, background: panelColor, borderRadius: '2px' }} />
                                <div style={{ flex: 1, background: panelColor, borderRadius: '2px' }} />
                            </>
                        )}
                    </div>
                </div>
            );
        }

        if (layout === 'Portrait') {
            return (
                <div style={{
                    width: '65%',
                    height: '85%',
                    background: '#ffffff',
                    border: '1.5px solid #E2E8F0',
                    borderRadius: '4px',
                    padding: '6px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '5px',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.05)'
                }}>
                    {/* Banner */}
                    <div style={{ height: '12%', background: headerColor, borderRadius: '2px' }} />
                    {/* Rows */}
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '5px' }}>
                        <div style={{ flex: 1.5, background: panelColor, borderRadius: '2px' }} />
                        <div style={{ flex: 1, display: 'flex', gap: '4px' }}>
                            <div style={{ flex: 1, background: panelColor, borderRadius: '2px' }} />
                            <div style={{ flex: 1, background: panelColor, borderRadius: '2px' }} />
                        </div>
                        <div style={{ flex: 1.2, background: panelColor, borderRadius: '2px' }} />
                    </div>
                </div>
            );
        }

        // Square layout
        return (
            <div style={{
                width: '75%',
                height: '75%',
                background: '#ffffff',
                border: '1.5px solid #E2E8F0',
                borderRadius: '4px',
                padding: '6px',
                display: 'flex',
                flexDirection: 'column',
                gap: '5px',
                boxShadow: '0 2px 8px rgba(0,0,0,0.05)'
            }}>
                <div style={{ height: '15%', background: headerColor, borderRadius: '2px' }} />
                <div style={{ display: 'flex', flex: 1, gap: '4px' }}>
                    <div style={{ flex: 1, background: panelColor, borderRadius: '2px' }} />
                    <div style={{ flex: 1, background: panelColor, borderRadius: '2px' }} />
                </div>
            </div>
        );
    };

    return (
        <div 
        onDoubleClick={onDoubleClick}
        style={{
            background: dashboard.cardInfoBg,
            borderRadius: dashboard.cardRadius,
            boxShadow: dashboard.cardShadow,
            border: '1px solid #E2E8F0',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            transition: 'box-shadow 0.2s ease, border-color 0.2s ease',
            cursor: 'pointer',
        }}
        className="group"
        onMouseEnter={e => {
            e.currentTarget.style.boxShadow = dashboard.cardHoverShadow;
            e.currentTarget.style.borderColor = brand.primary;
        }}
        onMouseLeave={e => {
            e.currentTarget.style.boxShadow = dashboard.cardShadow;
            e.currentTarget.style.borderColor = '#E2E8F0';
        }}
        >
            {/* Poster Schematic Area */}
            <div style={{
                height: '150px',
                background: styleType === 'oslo' ? '#eaece6' : styleType === 'landscape-1' ? '#253f34' : styleType === 'landscape-2' ? '#172721' : '#f5f7f3',
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden'
            }}>
                {poster.thumbnail ? (
                    <img
                        src={poster.thumbnail}
                        alt={title}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                ) : (
                    renderPosterGrid()
                )}

                {/* Aspect ratio/Layout Chip Top-Left */}
                <span style={{
                    position: 'absolute',
                    top: '8px',
                    left: '8px',
                    fontSize: '10px',
                    fontWeight: 600,
                    padding: '3px 8px',
                    borderRadius: '12px',
                    background: 'rgba(255,255,255,0.9)',
                    color: brand.primary,
                    boxShadow: '0 2px 4px rgba(0,0,0,0.06)'
                }}>
                    {layout}
                </span>
            </div>

            {/* Poster Details */}
            <div style={{
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                flex: 1,
                justifyContent: 'space-between',
            }}>
                {/* Title */}
                <h3 style={{
                    margin: '0 0 10px 0',
                    fontFamily: 'Manrope, sans-serif',
                    fontSize: '13px',
                    fontWeight: 600,
                    color: brand.primary,
                    lineHeight: '1.4',
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    minHeight: '36px',
                }}>
                    {title}
                </h3>

                {/* Footer metrics */}
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginTop: 'auto',
                    borderTop: `1px solid ${brand.secondary}`,
                    paddingTop: '8px',
                }}>
                    <span style={{
                        fontSize: '11px',
                        fontWeight: 500,
                        color: dashboard.sidebarInactiveText,
                    }}>
                        {category}
                    </span>

                    {/* Stats */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#7a8c82' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '2px', fontSize: '11px' }}>
                            <Eye size={12} />
                            <span>{views}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '2px', fontSize: '11px' }}>
                            <Download size={12} />
                            <span>{downloads}</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
