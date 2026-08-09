import { Eye, Download, CheckCircle2 } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';

export default function IllustrationCard({ illustration, onDoubleClick }) {
    const { title, views, downloads, author, gradient, styleType } = illustration;

    // Renders a high-fidelity stylized vector representation inside the thumbnail area
    const renderMiniIllustration = () => {
        if (styleType === 'nerve-model') {
            return (
                <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
                    {/* Glowing neural path */}
                    <svg viewBox="0 0 100 100" style={{ width: '100%', height: '100%', stroke: '#61dafb', strokeWidth: 1.5, fill: 'none' }}>
                        <path d="M 50 10 C 30 30, 20 60, 50 90" strokeDasharray="3, 3" />
                        <path d="M 50 10 C 70 30, 80 60, 50 90" />
                        <path d="M 10 50 Q 50 50 90 50" stroke="#4db6ac" />
                        {/* Nodes */}
                        <circle cx="50" cy="10" r="4" fill="#ffeb3b" />
                        <circle cx="50" cy="90" r="4" fill="#ffeb3b" />
                        <circle cx="30" cy="35" r="3.5" fill="#e91e63" />
                        <circle cx="70" cy="35" r="3.5" fill="#e91e63" />
                        <circle cx="50" cy="50" r="6" fill="#8e24aa" />
                        <circle cx="25" cy="65" r="3" fill="#26a69a" />
                        <circle cx="75" cy="65" r="3" fill="#26a69a" />
                    </svg>
                    <div className="absolute inset-0 bg-black/10 transition-opacity hover:bg-black/0" />
                </div>
            );
        }

        if (styleType === 'drug-delivery') {
            return (
                <div style={{ position: 'relative', width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifycontent: 'center' }}>
                    {/* Spherical liposome bilayer */}
                    <div style={{
                        width: '70px',
                        height: '70px',
                        borderRadius: '50%',
                        border: '4px dashed #81c784',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        animation: 'spin 20s linear infinite'
                    }}>
                        <div style={{
                            width: '45px',
                            height: '45px',
                            borderRadius: '50%',
                            border: '3px solid #4db6ac',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                        }}>
                            {/* Inner drug payload particles */}
                            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#ff1744', margin: '2px' }} />
                            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#ff1744', margin: '2px' }} />
                        </div>
                    </div>
                    {/* Surrounding free molecules */}
                    <div style={{ position: 'absolute', top: '20px', left: '20px', width: '6px', height: '6px', borderRadius: '50%', background: '#2979ff' }} />
                    <div style={{ position: 'absolute', bottom: '22px', right: '25px', width: '8px', height: '8px', borderRadius: '50%', background: '#2979ff' }} />
                    <div style={{ position: 'absolute', top: '40px', right: '15px', width: '6px', height: '6px', borderRadius: '50%', background: '#2979ff' }} />
                </div>
            );
        }

        if (styleType === 'gut-membrane') {
            return (
                <div style={{ position: 'relative', width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifycontent: 'space-between', padding: '12px' }}>
                    {/* Gut villi structure */}
                    <div style={{ display: 'flex', gap: '4px', height: '70%', alignItems: 'flex-end' }}>
                        {[40, 65, 50, 75, 45, 60].map((h, i) => (
                            <div key={i} style={{
                                flex: 1,
                                height: `${h}%`,
                                background: 'linear-gradient(to top, #ff8a80, #ff5252)',
                                borderRadius: '8px 8px 0 0',
                                position: 'relative',
                                display: 'flex',
                                justifycontent: 'center'
                            }}>
                                {/* Bacteria on villi */}
                                {i % 2 === 0 && (
                                    <div style={{
                                        position: 'absolute',
                                        top: '-8px',
                                        width: '6px',
                                        height: '10px',
                                        borderRadius: '3px',
                                        background: '#4caf50',
                                        transform: 'rotate(15deg)'
                                    }} />
                                )}
                            </div>
                        ))}
                    </div>
                    {/* Mucosa layer */}
                    <div style={{ height: '8px', width: '100%', background: '#e0f2f1', borderRadius: '4px' }} />
                </div>
            );
        }

        // Generic beautiful molecule path for other types
        return (
            <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifycontent: 'center' }}>
                <svg viewBox="0 0 100 100" style={{ width: '60%', height: '60%', stroke: '#757575', strokeWidth: 2 }}>
                    <line x1="20" y1="50" x2="40" y2="30" />
                    <line x1="40" y1="30" x2="60" y2="30" />
                    <line x1="60" y1="30" x2="80" y2="50" />
                    <line x1="80" y1="50" x2="60" y2="70" />
                    <line x1="60" y1="70" x2="40" y2="70" />
                    <line x1="40" y1="70" x2="20" y2="50" />
                    {/* Double bonds */}
                    <line x1="43" y1="35" x2="57" y2="35" stroke="#333" />
                    <line x1="25" y1="50" x2="38" y2="67" stroke="#333" />
                    {/* Atoms */}
                    <circle cx="20" cy="50" r="5" fill="#f44336" stroke="none" />
                    <circle cx="40" cy="30" r="4.5" fill="#3f51b5" stroke="none" />
                    <circle cx="60" cy="30" r="4.5" fill="#3f51b5" stroke="none" />
                    <circle cx="80" cy="50" r="5" fill="#4caf50" stroke="none" />
                </svg>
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
            {/* Thumbnail Header */}
            <div style={{
                height: '150px',
                background: gradient || dashboard.cardPreviewBg,
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden'
            }}>
                {illustration.thumbnail ? (
                    <img
                        src={illustration.thumbnail}
                        alt={title}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                ) : (
                    renderMiniIllustration()
                )}

                {/* Category Chip Top-Left */}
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
                    {illustration.category}
                </span>
            </div>

            {/* Content Details */}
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

                {/* Footer with stats or author */}
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginTop: 'auto',
                    borderTop: `1px solid ${brand.secondary}`,
                    paddingTop: '8px',
                }}>
                    {/* Creator Info */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <img
                            src={author.avatar}
                            alt={author.name}
                            style={{
                                width: '18px',
                                height: '18px',
                                borderRadius: '50%',
                                objectFit: 'cover'
                            }}
                        />
                        <span style={{
                            fontSize: '11px',
                            fontWeight: 500,
                            color: dashboard.sidebarInactiveText,
                            maxWidth: '70px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '2px',
                        }}>
                            {author.name}
                            {author.verified && (
                                <CheckCircle2 size={10} style={{ color: brand.accent, fill: brand.accentLight }} />
                            )}
                        </span>
                    </div>

                    {/* Stats */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#7a8c82' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '2px', fontSize: '11px' }}>
                            <Eye size={12} />
                            <span>{views}</span>
                        </div>
                        {downloads && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '2px', fontSize: '11px' }}>
                                <Download size={12} />
                                <span>{downloads}</span>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
