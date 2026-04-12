import { dashboard, brand } from '@/theme/colors';

/**
 * PlaceholderSection — used for feature areas not yet available:
 * Posters, Graphs, Community Templates.
 *
 * @param {string}  title       Section heading text
 * @param {string}  subtitle    Descriptor / teaser line
 * @param {Array}   mockCards   Optional array of { label, tag } objects for preview chips
 * @param {React.ReactNode} icon  Lucide icon element (or any SVG)
 */
export default function PlaceholderSection({ title, subtitle, mockCards = [], icon }) {
    return (
        <section style={{ marginBottom: '48px' }}>
            {/* Section header */}
            <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '16px',
            }}>
                <div>
                    <h2 style={{
                        margin: 0,
                        fontFamily: 'Manrope, sans-serif',
                        fontWeight: 700,
                        fontSize: '17px',
                        letterSpacing: '-0.02em',
                        color: dashboard.sectionTitle,
                    }}>
                        {title}
                    </h2>
                    {subtitle && (
                        <p style={{
                            margin: '3px 0 0',
                            fontFamily: 'Inter, sans-serif',
                            fontSize: '12px',
                            color: dashboard.sectionSubtitle,
                        }}>
                            {subtitle}
                        </p>
                    )}
                </div>

                {/* Coming soon chip */}
                <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    background: dashboard.chipBg,
                    color: dashboard.chipText,
                    borderRadius: '100px',
                    padding: '4px 12px',
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '11px',
                    fontWeight: 600,
                    letterSpacing: '0.01em',
                }}>
                    Coming soon
                </span>
            </div>

            {/* Placeholder content area */}
            <div style={{
                background: dashboard.placeholderBg,
                borderRadius: '12px',
                padding: '28px 24px',
                border: `1px solid ${dashboard.placeholderBorder}`,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '20px',
            }}>
                {icon && (
                    <div style={{
                        width: '48px',
                        height: '48px',
                        borderRadius: '12px',
                        background: dashboard.sidebarBg,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: dashboard.emptyIcon,
                    }}>
                        {icon}
                    </div>
                )}

                <p style={{
                    margin: 0,
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '13px',
                    color: dashboard.placeholderText,
                    textAlign: 'center',
                    maxWidth: '380px',
                }}>
                    {subtitle || `${title} will appear here once available.`}
                </p>

                {/* Preview chips — sample template names */}
                {mockCards.length > 0 && (
                    <div style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '8px',
                        justifyContent: 'center',
                    }}>
                        {mockCards.map(card => (
                            <div
                                key={card.label}
                                style={{
                                    background: dashboard.cardInfoBg,
                                    borderRadius: '8px',
                                    padding: '10px 16px',
                                    boxShadow: dashboard.cardShadow,
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '8px',
                                    opacity: 0.7,
                                }}
                            >
                                <span style={{
                                    fontFamily: 'Manrope, sans-serif',
                                    fontSize: '12px',
                                    fontWeight: 600,
                                    color: brand.primary,
                                }}>
                                    {card.label}
                                </span>
                                {card.tag && (
                                    <span style={{
                                        background: dashboard.chipBg,
                                        color: dashboard.chipText,
                                        borderRadius: '100px',
                                        padding: '2px 8px',
                                        fontSize: '10px',
                                        fontFamily: 'Inter, sans-serif',
                                        fontWeight: 600,
                                    }}>
                                        {card.tag}
                                    </span>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </section>
    );
}
