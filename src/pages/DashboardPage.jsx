import { dashboard } from '@/theme/colors';
import { SideNavBar, SketchGrid } from '@/features/dashboard';
import { useSearchParams, Navigate } from 'react-router-dom';

const SIDEBAR_WIDTH = '232px';
const SIDEBAR_LEFT = '16px';
const TOPBAR_HEIGHT = '64px';

export default function DashboardPage() {
    const [searchParams] = useSearchParams();
    const activeView = searchParams.get('view');
    const activeFolderId = searchParams.get('folderId');

    if (!activeView && !activeFolderId) {
        const nextParams = new URLSearchParams(searchParams);
        nextParams.set('view', 'my-files');
        return <Navigate to={`/dashboard?${nextParams.toString()}`} replace />;
    }

    let titleText = 'My files';
    if (activeView === 'shared') {
        titleText = 'Shared files';
    } else if (activeFolderId) {
        titleText = ''; // Let SketchGrid's folder header speak for itself
    }

    return (
        <div style={{
            height: '100vh',
            overflow: 'hidden',
            background: dashboard.pageBg,
            fontFamily: 'Inter, sans-serif',
        }}>
            {/* Google Fonts */}
            <style>{`
                @import url('https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Inter:wght@400;500;600&display=swap');
            `}</style>

            <SideNavBar />

            {/* Main scrollable content — offset for fixed TopNav + Sidebar */}
            <main style={{
                marginLeft: `calc(${SIDEBAR_LEFT} + ${SIDEBAR_WIDTH} + 24px)`,
                paddingTop: `calc(${TOPBAR_HEIGHT} + 32px)`,
                paddingRight: '32px',
                paddingBottom: '48px',
                height: '100vh',
                boxSizing: 'border-box',
                transition: 'margin-left 0.22s ease',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
            }}>
                {/* My Files */}
                <section style={{
                    marginBottom: '0px',
                    display: 'flex',
                    flexDirection: 'column',
                    flex: 1,
                    overflow: 'hidden',
                }}>
                    <div style={{
                        display: 'flex',
                        flexDirection: 'column',
                        flex: 1,
                        overflow: 'hidden',
                    }}>
                        {titleText && (
                            <h2 style={{
                                margin: '0 0 20px',
                                fontFamily: 'Manrope, sans-serif',
                                fontWeight: 700,
                                fontSize: '18px',
                                color: dashboard.sectionTitle,
                                letterSpacing: '-0.01em',
                                flexShrink: 0,
                            }}>
                                {titleText}
                            </h2>
                        )}
                        <SketchGrid />
                    </div>
                </section>
            </main>
        </div>
    );
}
