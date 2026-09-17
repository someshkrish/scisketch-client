import { dashboard } from '@/theme/colors';
import { SketchGrid } from '@/features/dashboard';
import { useI18n } from '@/features/i18n';
import { useSearchParams, Navigate } from 'react-router-dom';

export default function DashboardPage() {
    const { t } = useI18n();
    const [searchParams] = useSearchParams();
    const activeView = searchParams.get('view');
    const activeFolderId = searchParams.get('folderId');

    if (!activeView && !activeFolderId) {
        const nextParams = new URLSearchParams(searchParams);
        nextParams.set('view', 'my-files');
        return <Navigate to={`/dashboard?${nextParams.toString()}`} replace />;
    }

    let titleText = t('sidebar.myFiles');
    if (activeView === 'shared') {
        titleText = t('sidebar.sharedFiles');
    } else if (activeFolderId) {
        titleText = ''; // Let SketchGrid's folder header speak for itself
    }

    return (
        <div style={{
            flex: 1,
            minHeight: 0,
            paddingBottom: '48px',
            boxSizing: 'border-box',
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
        </div>
    );
}
