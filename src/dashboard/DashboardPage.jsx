import { dashboard } from '@/theme/colors';
import TopNavBar from './TopNavBar';
import SideNavBar from './SideNavBar';
import { SketchGrid } from './index';

const SIDEBAR_WIDTH = '232px';
const SIDEBAR_LEFT = '16px';
const TOPBAR_HEIGHT = '64px';

export default function DashboardPage() {
    return (
        <div style={{
            minHeight: '100vh',
            background: dashboard.pageBg,
            fontFamily: 'Inter, sans-serif',
        }}>
            {/* Google Fonts */}
            <style>{`
                @import url('https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Inter:wght@400;500;600&display=swap');
            `}</style>

            <TopNavBar />
            <SideNavBar />

            {/* Main scrollable content — offset for fixed TopNav + Sidebar */}
            <main style={{
                marginLeft: `calc(${SIDEBAR_LEFT} + ${SIDEBAR_WIDTH} + 24px)`,
                paddingTop: `calc(${TOPBAR_HEIGHT} + 32px)`,
                paddingRight: '32px',
                paddingBottom: '48px',
                minHeight: '100vh',
                boxSizing: 'border-box',
                transition: 'margin-left 0.22s ease',
            }}>
                {/* My Files */}
                <section style={{ marginBottom: '48px' }}>
                    <div>
                        <h2 style={{
                            margin: '0 0 20px',
                            fontFamily: 'Manrope, sans-serif',
                            fontWeight: 700,
                            fontSize: '18px',
                            color: dashboard.sectionTitle,
                            letterSpacing: '-0.01em',
                        }}>
                            My files
                        </h2>
                        <SketchGrid />
                    </div>
                </section>
            </main>
        </div>
    );
}
