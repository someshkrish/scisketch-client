import { useEffect, useRef, useState } from 'react';
import { UploadCloud, Image as ImageIcon, ShieldCheck } from 'lucide-react';
import { dashboard, brand } from '@/theme/colors';
import { SideNavBar } from '@/features/dashboard';
import { listPublishedIcons, publishIcon } from '@/services';

const SIDEBAR_WIDTH = '232px';
const SIDEBAR_LEFT = '16px';
const TOPBAR_HEIGHT = '64px';

function formatSize(mb) {
    if (mb < 1) return `${(mb * 1024).toFixed(1)} KB`;
    return `${mb.toFixed(1)} MB`;
}

export default function AdminIconsPage() {
    const [icons, setIcons] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState(null);
    const fileInputRef = useRef(null);

    const loadIcons = async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await listPublishedIcons();
            setIcons(data);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadIcons();
    }, []);

    const handleFileChosen = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;

        setUploading(true);
        setUploadError(null);
        try {
            await publishIcon(file);
            await loadIcons();
        } catch (err) {
            setUploadError(err.message);
        } finally {
            setUploading(false);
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
                <div style={{ width: '100%', maxWidth: '720px' }}>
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
                            Published Icons
                        </h2>
                    </div>
                    <p style={{
                        margin: '4px 0 24px',
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '13px',
                        color: dashboard.sectionSubtitle,
                    }}>
                        Icons uploaded here are marked "published by SciSketch" and are visible to every user.
                    </p>

                    {/* Upload control */}
                    <div style={{
                        background: '#FFFFFF',
                        border: `1px dashed ${dashboard.placeholderBorder}`,
                        borderRadius: '16px',
                        padding: '28px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '10px',
                        marginBottom: '28px',
                    }}>
                        <UploadCloud size={26} color={brand.accent} strokeWidth={1.5} />
                        <button
                            id="admin-upload-icon-btn"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={uploading}
                            style={{
                                padding: '9px 18px',
                                border: 'none',
                                borderRadius: '8px',
                                background: brand.primary,
                                color: '#FFFFFF',
                                cursor: uploading ? 'default' : 'pointer',
                                fontSize: '13px',
                                fontFamily: 'Inter, sans-serif',
                                fontWeight: 600,
                                opacity: uploading ? 0.6 : 1,
                            }}
                        >
                            {uploading ? 'Uploading…' : 'Upload icon'}
                        </button>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".svg,image/svg+xml,application/json"
                            onChange={handleFileChosen}
                            style={{ display: 'none' }}
                        />
                        {uploadError && (
                            <span style={{ fontSize: '12px', color: dashboard.menuDanger }}>
                                {uploadError}
                            </span>
                        )}
                    </div>

                    {/* Listing */}
                    {error && (
                        <div style={{
                            padding: '20px 24px',
                            borderRadius: '8px',
                            background: '#FEF2F2',
                            color: dashboard.menuDanger,
                            fontSize: '13px',
                        }}>
                            Could not load published icons — {error}
                        </div>
                    )}

                    {!error && !loading && icons.length === 0 && (
                        <div style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '12px',
                            padding: '48px 24px',
                            background: dashboard.placeholderBg,
                            borderRadius: '12px',
                            border: `1px solid ${dashboard.placeholderBorder}`,
                        }}>
                            <ImageIcon size={32} color={dashboard.emptyIcon} strokeWidth={1.5} />
                            <p style={{
                                margin: 0,
                                fontSize: '13px',
                                color: dashboard.placeholderText,
                                textAlign: 'center',
                            }}>
                                No icons published yet.
                            </p>
                        </div>
                    )}

                    {!error && icons.length > 0 && (
                        <div style={{
                            background: '#FFFFFF',
                            border: `1px solid ${dashboard.placeholderBorder}`,
                            borderRadius: '16px',
                            overflow: 'hidden',
                        }}>
                            {icons.map(icon => (
                                <div key={icon.fileId} style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '14px',
                                    padding: '14px 20px',
                                    borderBottom: `1px solid ${dashboard.placeholderBorder}`,
                                }}>
                                    <ImageIcon size={16} color={brand.accent} strokeWidth={1.75} />
                                    <span style={{
                                        flex: 1,
                                        fontSize: '13px',
                                        color: dashboard.sectionTitle,
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap',
                                    }}>
                                        {icon.name}
                                    </span>
                                    <span style={{ fontSize: '12px', color: dashboard.placeholderText }}>
                                        {formatSize(icon.sizeMb)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}
