import { CheckCircle2 } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';

const renderMiniPreview = (styleType, gradient, i) => {
    if (!styleType) {
        return (
            <svg viewBox="0 0 100 100" style={{ width: '40%', height: '40%', opacity: 0.6, fill: 'none', stroke: '#ffffff', strokeWidth: 4 }}>
                {i % 4 === 0 && <circle cx="50" cy="50" r="30" />}
                {i % 4 === 1 && <path d="M 20 20 L 80 80 M 80 20 L 20 80" />}
                {i % 4 === 2 && <polygon points="50,15 90,85 10,85" />}
                {i % 4 === 3 && <rect x="20" y="20" width="60" height="60" rx="10" />}
            </svg>
        );
    }

    if (styleType === 'nerve-model') {
        return (
            <svg viewBox="0 0 100 100" style={{ width: '100%', height: '100%', stroke: '#61dafb', strokeWidth: 2, fill: 'none', padding: '4px' }}>
                <path d="M 50 10 C 30 30, 20 60, 50 90" strokeDasharray="2, 2" />
                <path d="M 50 10 C 70 30, 80 60, 50 90" />
                <path d="M 10 50 Q 50 50 90 50" stroke="#4db6ac" />
                <circle cx="50" cy="10" r="5" fill="#ffeb3b" />
                <circle cx="50" cy="90" r="5" fill="#ffeb3b" />
                <circle cx="50" cy="50" r="8" fill="#8e24aa" />
            </svg>
        );
    }
    if (styleType === 'drug-delivery') {
        return (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '50%', border: '2.5px dashed #81c784', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <div style={{ width: '22px', height: '22px', borderRadius: '50%', border: '1.5px solid #4db6ac', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span style={{ width: '4px', height: '4px', borderRadius: '50%', background: '#ff1744', margin: '1px' }} />
                    </div>
                </div>
            </div>
        );
    }
    if (styleType === 'gut-membrane') {
        return (
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: '100%', height: '100%', padding: '6px' }}>
                <div style={{ display: 'flex', gap: '2px', height: '70%', alignItems: 'flex-end' }}>
                    {[25, 45, 35, 55, 30, 40].map((h, idx) => (
                        <div key={idx} style={{ flex: 1, height: `${h}%`, background: 'linear-gradient(to top, #ff8a80, #ff5252)', borderRadius: '3px 3px 0 0' }} />
                    ))}
                </div>
                <div style={{ height: '4px', width: '100%', background: '#e0f2f1', borderRadius: '2px' }} />
            </div>
        );
    }
    if (styleType === 'genome-editing') {
        return (
            <svg viewBox="0 0 100 100" style={{ width: '80%', height: '80%', stroke: '#ffffff', strokeWidth: 2.5, fill: 'none' }}>
                <path d="M 20 20 C 40 40, 60 40, 80 20" stroke="#ffeb3b" />
                <path d="M 20 80 C 40 60, 60 60, 80 80" stroke="#81c784" />
                <line x1="35" y1="32" x2="35" y2="68" stroke="#4db6ac" />
                <line x1="50" y1="36" x2="50" y2="64" stroke="#4db6ac" />
                <line x1="65" y1="32" x2="65" y2="68" stroke="#4db6ac" />
            </svg>
        );
    }
    if (styleType === 'glioma') {
        return (
            <svg viewBox="0 0 100 100" style={{ width: '80%', height: '80%', fill: 'none' }}>
                <circle cx="50" cy="50" r="28" stroke="#ffffff" strokeWidth="2.5" />
                <circle cx="50" cy="50" r="12" fill="#e91e63" />
                <path d="M 30 30 Q 50 40 70 30" stroke="#2979ff" strokeWidth="2" />
                <path d="M 30 70 Q 50 60 70 70" stroke="#2979ff" strokeWidth="2" />
            </svg>
        );
    }
    
    const isDark = styleType === 'landscape-1' || styleType === 'landscape-2';
    const panelColor = isDark ? 'rgba(255, 255, 255, 0.2)' : 'rgba(45, 74, 62, 0.12)';
    const headerColor = isDark ? 'rgba(255, 255, 255, 0.4)' : 'rgba(45, 74, 62, 0.22)';
    const isPortrait = styleType === 'portrait-1';
    const brandPrimary = '#23493E';
    
    return (
        <div style={{
            width: isPortrait ? '55%' : '80%',
            height: isPortrait ? '80%' : '65%',
            background: isDark ? brandPrimary : '#ffffff',
            border: '1px solid #E2E8F0',
            borderRadius: '2px',
            padding: '3px',
            display: 'flex',
            flexDirection: 'column',
            gap: '2.5px',
            boxShadow: '0 1px 4px rgba(0,0,0,0.05)'
        }}>
            <div style={{ height: '15%', background: headerColor, borderRadius: '1px', width: '100%' }} />
            <div style={{ display: 'flex', flex: 1, gap: '2.5px' }}>
                <div style={{ flex: 1, background: panelColor, borderRadius: '1px' }} />
                <div style={{ flex: 1, background: panelColor, borderRadius: '1px' }} />
                {!isPortrait && <div style={{ flex: 1, background: panelColor, borderRadius: '1px' }} />}
            </div>
        </div>
    );
};

export default function CreatorCard({ creator }) {
    const { name, avatar, title, verified, previews } = creator;

    return (
        <div style={{
            background: dashboard.cardInfoBg,
            borderRadius: '12px',
            border: '1px solid #E2E8F0',
            padding: '16px 20px',
            display: 'flex',
            alignItems: 'center',
            gap: '24px',
            boxShadow: dashboard.cardShadow,
            transition: 'box-shadow 0.2s ease, border-color 0.2s ease',
        }}
        className="hover:shadow-md"
        onMouseEnter={e => {
            e.currentTarget.style.borderColor = brand.primary;
        }}
        onMouseLeave={e => {
            e.currentTarget.style.borderColor = '#E2E8F0';
        }}
        >
            {/* Left: Bio Info */}
            <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '16px',
                flex: '1',
                minWidth: '280px'
            }}>
                {/* Avatar with absolute verified badge */}
                <div style={{ position: 'relative', width: '56px', height: '56px', flexShrink: 0 }}>
                    <img
                        src={avatar}
                        alt={name}
                        style={{
                            width: '100%',
                            height: '100%',
                            borderRadius: '50%',
                            objectFit: 'cover',
                            border: `2px solid ${brand.secondary}`
                        }}
                    />
                    {verified && (
                        <div style={{
                            position: 'absolute',
                            bottom: '0',
                            right: '0',
                            background: '#ffffff',
                            borderRadius: '50%',
                            padding: '1px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
                        }}>
                            <CheckCircle2 size={15} style={{ color: brand.accent, fill: '#ffffff' }} />
                        </div>
                    )}
                </div>

                {/* Details */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <h4 style={{
                        margin: 0,
                        fontFamily: 'Manrope, sans-serif',
                        fontSize: '15px',
                        fontWeight: 700,
                        color: brand.primary,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px'
                    }}>
                        {name}
                    </h4>
                    <p style={{
                        margin: 0,
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '12px',
                        color: dashboard.sidebarInactiveText,
                        lineHeight: '1.4',
                        maxWidth: '240px',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                    }}>
                        {title}
                    </p>
                </div>
            </div>

            {/* Right: 5 Horizontal Previews */}
            <div style={{
                display: 'flex',
                gap: '8px',
                flexShrink: 0
            }}>
                {previews.map((preview, i) => {
                    const isImageUrl = preview.thumbnailUrl !== null && preview.thumbnailUrl !== undefined;
                    return (
                        <div
                            key={preview.id || i}
                            style={{
                                width: '84px',
                                height: '56px',
                                borderRadius: '6px',
                                background: isImageUrl ? '#FFFFFF' : preview.gradient,
                                border: '1px solid #E2E8F0',
                                opacity: 0.9,
                                boxShadow: 'inset 0 0 10px rgba(0,0,0,0.05)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                overflow: 'hidden'
                            }}
                            title={preview.name}
                        >
                            {isImageUrl ? (
                                <img 
                                    src={preview.thumbnailUrl} 
                                    alt={preview.name} 
                                    style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
                                />
                            ) : (
                                renderMiniPreview(preview.styleType, preview.gradient, i)
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
