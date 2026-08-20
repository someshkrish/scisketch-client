import { useEffect, useState } from 'react';
import { ShieldCheck, Eye, Download as DownloadIcon, Trash2, ImageOff } from 'lucide-react';
import { dashboard, brand } from '@/theme/colors';
import { SideNavBar } from '@/features/dashboard';
import { ConfirmDialog } from '@/components/ui';
import { listAdminTemplates, unpublishTemplate } from '@/services';

const SIDEBAR_WIDTH = '232px';
const SIDEBAR_LEFT = '16px';
const TOPBAR_HEIGHT = '64px';

const TYPE_LABELS = { 1: 'Illustration', 3: 'Poster' };

export default function AdminTemplatesPage() {
    const [templates, setTemplates] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const [unpublishing, setUnpublishing] = useState(null);
    const [unpublishError, setUnpublishError] = useState(null);
    const [unpublishBusy, setUnpublishBusy] = useState(false);

    const load = async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await listAdminTemplates();
            setTemplates(data);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, []);

    const handleUnpublish = async () => {
        if (!unpublishing) return;
        setUnpublishBusy(true);
        setUnpublishError(null);
        try {
            await unpublishTemplate(unpublishing.id);
            setTemplates((prev) => prev.filter((t) => t.id !== unpublishing.id));
            setUnpublishing(null);
        } catch (err) {
            setUnpublishError(err.message);
        } finally {
            setUnpublishBusy(false);
        }
    };

    return (
        <div style={{
            height: '100vh',
            overflow: 'hidden',
            background: dashboard.pageBg,
            fontFamily: 'Inter, sans-serif',
        }}>
            <SideNavBar />

            <main style={{
                marginLeft: `calc(${SIDEBAR_LEFT} + ${SIDEBAR_WIDTH} + 24px)`,
                paddingTop: `calc(${TOPBAR_HEIGHT} + 32px)`,
                paddingRight: '32px',
                paddingBottom: '48px',
                height: '100vh',
                boxSizing: 'border-box',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
            }}>
                <div style={{ width: '100%', maxWidth: '860px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                        <ShieldCheck size={20} color={dashboard.sectionTitle} strokeWidth={1.75} />
                        <h2 style={{
                            margin: 0,
                            fontFamily: 'Manrope, sans-serif',
                            fontWeight: 700,
                            fontSize: '18px',
                            color: dashboard.sectionTitle,
                            letterSpacing: '-0.01em',
                        }}>
                            Published Templates
                        </h2>
                    </div>
                    <p style={{
                        margin: '4px 0 24px',
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '13px',
                        color: dashboard.sectionSubtitle,
                    }}>
                        Any signed-in user can publish a sketch as a template from the editor's own Publish
                        button — this page is for reviewing what's live and unpublishing anything that shouldn't be.
                    </p>

                    {error && (
                        <div style={{
                            padding: '12px 16px', marginBottom: '16px',
                            background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '10px',
                            color: '#B91C1C', fontSize: '13px',
                        }}>
                            {error}
                        </div>
                    )}

                    {loading ? (
                        <div style={{ textAlign: 'center', color: dashboard.sectionSubtitle, padding: '48px 0', fontSize: '13px' }}>
                            Loading…
                        </div>
                    ) : templates.length === 0 ? (
                        <div style={{ textAlign: 'center', color: dashboard.sectionSubtitle, padding: '48px 0', fontSize: '13px' }}>
                            No templates published yet.
                        </div>
                    ) : (
                        <div style={{
                            background: '#FFFFFF',
                            border: `1px solid ${dashboard.placeholderBorder}`,
                            borderRadius: '14px',
                            overflow: 'hidden',
                        }}>
                            {templates.map((t, i) => (
                                <div
                                    key={t.id}
                                    style={{
                                        display: 'flex', alignItems: 'center', gap: '14px',
                                        padding: '12px 16px',
                                        borderTop: i === 0 ? 'none' : `1px solid ${dashboard.placeholderBorder}`,
                                    }}
                                >
                                    <div style={{
                                        width: '52px', height: '40px', borderRadius: '8px',
                                        background: dashboard.sidebarActiveBg,
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        flexShrink: 0, overflow: 'hidden',
                                    }}>
                                        {t.thumbnail ? (
                                            <img src={t.thumbnail} alt={t.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                        ) : (
                                            <ImageOff size={16} color={dashboard.sectionSubtitle} />
                                        )}
                                    </div>

                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{
                                            fontSize: '13px', fontWeight: 600, color: dashboard.sectionTitle,
                                            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                                        }}>
                                            {t.name || 'Untitled'}
                                        </div>
                                        <div style={{ fontSize: '11.5px', color: dashboard.sectionSubtitle, marginTop: '2px' }}>
                                            {TYPE_LABELS[t.type] || 'Sketch'}
                                            {t.category ? ` · ${t.category}` : ''}
                                            {t.publisherEmail ? ` · ${t.publisherName || t.publisherEmail}` : ''}
                                        </div>
                                    </div>

                                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px', color: dashboard.sectionSubtitle, fontSize: '12px', flexShrink: 0 }}>
                                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                            <Eye size={13} /> {t.views ?? 0}
                                        </span>
                                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                            <DownloadIcon size={13} /> {t.downloads ?? 0}
                                        </span>
                                    </div>

                                    <button
                                        onClick={() => { setUnpublishing(t); setUnpublishError(null); }}
                                        title="Unpublish"
                                        style={{
                                            display: 'flex', alignItems: 'center', gap: '6px',
                                            padding: '6px 12px',
                                            border: '1px solid #FECACA', borderRadius: '8px',
                                            background: '#FFFFFF', color: '#DC2626',
                                            cursor: 'pointer', fontSize: '12px', fontWeight: 600,
                                            fontFamily: 'Inter, sans-serif', flexShrink: 0,
                                        }}
                                    >
                                        <Trash2 size={13} />
                                        Unpublish
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </main>

            <ConfirmDialog
                visible={!!unpublishing}
                title="Unpublish template"
                message={
                    unpublishError
                        ? unpublishError
                        : `Are you sure you want to unpublish "${unpublishing?.name || 'this template'}"? This removes it from the public gallery and cannot be undone.`
                }
                variant={unpublishError ? 'error' : 'warning'}
                saving={unpublishBusy}
                actions={[
                    { label: 'Cancel', onClick: () => { setUnpublishing(null); setUnpublishError(null); }, variant: 'secondary' },
                    { label: 'Unpublish', onClick: handleUnpublish, variant: 'danger' },
                ]}
                onBackdropClick={() => { if (!unpublishBusy) { setUnpublishing(null); setUnpublishError(null); } }}
            />
        </div>
    );
}
