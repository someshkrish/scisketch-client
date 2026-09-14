import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Loader2, AlertTriangle } from 'lucide-react';
import { brand } from '@/theme/colors';
import { resolveShareLink, getSketch } from '@/services';

/**
 * Landing page for a "General access" share link (`/l/:token`) -- see
 * SHARING_LINKS_DESIGN.md. Redeems the token, then routes into the resource
 * exactly like clicking its card would: a folder goes to the dashboard filtered
 * to it, a sketch goes to its editor (the route depends on its `type`, same
 * switch SketchGrid.jsx's card click uses).
 */
export default function ShareLinkRedirectPage() {
    const { token } = useParams();
    const navigate = useNavigate();
    const [error, setError] = useState(null);
    const started = useRef(false);

    useEffect(() => {
        if (started.current) return;
        started.current = true;

        resolveShareLink(token)
            .then(async ({ resourceType, resourceId }) => {
                if (resourceType === 'FOLDER') {
                    navigate(`/dashboard?folderId=${resourceId}`, { replace: true });
                    return;
                }
                const sketch = await getSketch(resourceId);
                if (sketch.type === 4) {
                    navigate(sketch.graphCount > 0
                        ? `/analysis?projectId=${resourceId}&view=graph`
                        : `/analysis?projectId=${resourceId}`, { replace: true });
                } else {
                    navigate(`${sketch.type === 3 ? '/poster' : '/illustration'}?id=${resourceId}`, { replace: true });
                }
            })
            .catch((err) => setError(err.message));
    }, [token, navigate]);

    return (
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: brand.surface }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px', padding: '32px', maxWidth: '360px', textAlign: 'center' }}>
                {error ? (
                    <>
                        <AlertTriangle size={28} color={brand.primary} />
                        <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '16px', color: brand.primary }}>
                            Can't open this link
                        </div>
                        <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '13px', color: '#64748B', lineHeight: 1.5 }}>
                            {error}
                        </div>
                        <button
                            onClick={() => navigate('/dashboard')}
                            style={{ marginTop: '8px', fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '13px', color: '#fff', background: brand.primary, border: 'none', borderRadius: '10px', padding: '10px 20px', cursor: 'pointer' }}
                        >
                            Go to dashboard
                        </button>
                    </>
                ) : (
                    <>
                        <Loader2 size={28} className="animate-spin" color={brand.primary} />
                        <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '13px', color: '#64748B' }}>
                            Opening shared file…
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
