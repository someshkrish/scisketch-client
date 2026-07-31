import { brand, dashboard } from '@/theme/colors';
import { PlayCircle, GraduationCap } from 'lucide-react';

const TUTORIALS = [
    {
        title: 'Getting Started with SciSketch Illustration Canvas',
        description: 'Learn the basics of Konva drawing, layers alignment, vector manipulation, and standard tools.',
        duration: '6 mins',
        type: 'video',
        category: 'Essentials'
    },
    {
        title: 'Creating Advanced Liposome Bilayers & Protein Visuals',
        description: 'How to use Mol* protein coordinates snapshots, thumbnail processing, and compound structures rendering.',
        duration: '12 mins',
        type: 'video',
        category: 'Molecular Design'
    },
    {
        title: 'Designing Conference Posters for Printing & Presentation',
        description: 'Using landscape layouts, grid divisions, typography hierarchy, and direct-to-S3 high-res exports.',
        duration: '8 mins',
        type: 'video',
        category: 'Layouts'
    },
    {
        title: 'Plotting Scientific Dataset Curves with Matplotlib Service',
        description: 'Exporting raw Excel sheets, applying active filters, creating box-plots or dose-response curves.',
        duration: '10 mins',
        type: 'video',
        category: 'Data Analytics'
    }
];

export default function LearningHubPage() {
    return (
        <div style={{
            height: '100vh',
            overflowY: 'auto',
            background: dashboard.pageBg,
            fontFamily: 'Inter, sans-serif',
        }}>
            <style>{`
                @import url('https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Inter:wght@400;500;600&display=swap');
            `}</style>

            {/* Main scrollable content */}
            <main style={{
                marginLeft: 'auto',
                marginRight: 'auto',
                maxWidth: '1200px',
                width: '100%',
                paddingTop: `calc(64px + 32px)`,
                paddingLeft: '32px',
                paddingRight: '32px',
                paddingBottom: '48px',
                minHeight: '100vh',
                boxSizing: 'border-box',
                display: 'flex',
                flexDirection: 'column',
            }}>
                <section style={{
                    marginBottom: '48px',
                    display: 'flex',
                    flexDirection: 'column',
                    flex: 1,
                }}>
                    <h2 style={{
                        margin: '0 0 10px',
                        fontFamily: 'Manrope, sans-serif',
                        fontWeight: 700,
                        fontSize: '18px',
                        color: dashboard.sectionTitle,
                        letterSpacing: '-0.01em',
                    }}>
                        Learning Hub
                    </h2>
                    <p style={{
                        margin: '0 0 32px',
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '14px',
                        color: dashboard.sidebarInactiveText,
                        maxWidth: '600px',
                        lineHeight: '1.5'
                    }}>
                        Welcome to SciSketch Learning Hub. Expand your scientific design workflows, master chemical pathways visualization, and learn to produce publication-grade charts.
                    </p>

                    {/* Banner Card */}
                    <div style={{
                        background: `linear-gradient(135deg, ${brand.primary} 0%, ${brand.primaryHover} 100%)`,
                        borderRadius: '12px',
                        padding: '28px 32px',
                        color: '#ffffff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '24px',
                        marginBottom: '36px',
                        boxShadow: '0 4px 20px rgba(45, 74, 62, 0.12)'
                    }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxWidth: '460px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <GraduationCap size={18} style={{ color: brand.slideActive }} />
                                <span style={{ fontFamily: 'Manrope, sans-serif', fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: brand.slideActive }}>
                                    Featured Course
                                </span>
                            </div>
                            <h3 style={{ margin: 0, fontFamily: 'Manrope, sans-serif', fontSize: '20px', fontWeight: 700 }}>
                                Scientific Illustration & Data Design masterclass
                            </h3>
                            <p style={{ margin: 0, fontFamily: 'Inter, sans-serif', fontSize: '13px', opacity: 0.85, lineHeight: '1.4' }}>
                                Get certified by the SciSketch illustration council. Learn the conventions of drawing cells, immunology structures, and layout design.
                            </p>
                        </div>
                        <button style={{
                            background: brand.slideActive,
                            color: brand.primary,
                            border: 'none',
                            cursor: 'pointer',
                            fontFamily: 'Manrope, sans-serif',
                            fontSize: '13px',
                            fontWeight: 700,
                            padding: '12px 24px',
                            borderRadius: '8px',
                            transition: 'opacity 0.15s'
                        }}
                        onMouseEnter={e => e.currentTarget.style.opacity = '0.9'}
                        onMouseLeave={e => e.currentTarget.style.opacity = '1'}
                        >
                            Start Learning
                        </button>
                    </div>

                    {/* Tutorials list title */}
                    <h3 style={{
                        margin: '0 0 20px',
                        fontFamily: 'Manrope, sans-serif',
                        fontWeight: 700,
                        fontSize: '15px',
                        color: brand.primary
                    }}>
                        Video Tutorials
                    </h3>

                    {/* Tutorials Grid */}
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                        gap: '24px',
                        marginBottom: '40px'
                    }}>
                        {TUTORIALS.map((tutorial, idx) => (
                            <div key={idx} style={{
                                background: '#ffffff',
                                border: `1px solid ${brand.border}`,
                                borderRadius: '12px',
                                overflow: 'hidden',
                                display: 'flex',
                                flexDirection: 'column',
                                boxShadow: dashboard.cardShadow,
                                transition: 'transform 0.2s, box-shadow 0.2s',
                                cursor: 'pointer'
                            }}
                            className="group hover:-translate-y-1 hover:shadow-md"
                            >
                                {/* Mini Video player thumbnail placeholder */}
                                <div style={{
                                    height: '140px',
                                    background: `linear-gradient(135deg, ${brand.secondary} 0%, #dce4db 100%)`,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    position: 'relative'
                                }}>
                                    <PlayCircle size={40} style={{ color: brand.primary, opacity: 0.8 }} />
                                    <span style={{
                                        position: 'absolute',
                                        bottom: '8px',
                                        right: '8px',
                                        background: 'rgba(0,0,0,0.7)',
                                        color: '#ffffff',
                                        fontSize: '10px',
                                        fontWeight: 600,
                                        padding: '2px 6px',
                                        borderRadius: '4px'
                                    }}>
                                        {tutorial.duration}
                                    </span>
                                </div>
                                <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', flex: 1 }}>
                                    <span style={{ fontSize: '11px', fontWeight: 600, color: brand.accent, textTransform: 'uppercase', marginBottom: '6px' }}>
                                        {tutorial.category}
                                    </span>
                                    <h4 style={{ margin: '0 0 8px 0', fontFamily: 'Manrope, sans-serif', fontSize: '14px', fontWeight: 700, color: brand.primary, lineHeight: '1.4' }}>
                                        {tutorial.title}
                                    </h4>
                                    <p style={{ margin: 0, fontFamily: 'Inter, sans-serif', fontSize: '12px', color: dashboard.sidebarInactiveText, lineHeight: '1.4' }}>
                                        {tutorial.description}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            </main>
        </div>
    );
}
