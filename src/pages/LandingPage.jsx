import { Navigate, useNavigate } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { useAuth } from '@/features/auth';
import { brand } from '@/theme/colors';
import { TryEditorMenu } from '@/features/sketch';

/** Simple single-page landing screen for anonymous visitors -- self-branches
 * like AuthPage (already-authenticated visitors are sent straight to the
 * dashboard, never shown marketing copy). Deliberately minimal: a hero and
 * three CTAs, no multi-section marketing site. */
export default function LandingPage() {
    const { status } = useAuth();
    const navigate = useNavigate();

    if (status === 'authenticated') {
        return <Navigate to="/dashboard" replace />;
    }

    return (
        <div
            className="flex min-h-[calc(100vh-73px)] items-center justify-center px-6 py-16 text-center"
            style={{ background: 'linear-gradient(135deg, #F2F6F3 0%, #D9E7E0 42%, #EDF2E8 100%)' }}
        >
            <div className="max-w-2xl">
                <h1 className="text-4xl font-semibold leading-tight md:text-5xl" style={{ color: brand.primary }}>
                    Scientific illustrations, posters and figures — made fast.
                </h1>
                <p className="mt-5 text-lg" style={{ color: '#5A6B63' }}>
                    Design publication-ready illustrations and posters, or turn your data into
                    polished figures. Try it right now — no account needed until you're ready to save.
                </p>
                <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
                    <TryEditorMenu
                        align="right"
                        renderTrigger={({ open, toggle }) => (
                            <button
                                type="button"
                                onClick={toggle}
                                className="flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-semibold transition-transform hover:-translate-y-0.5"
                                style={{ background: brand.primary, color: brand.white }}
                            >
                                Start creating
                                <ChevronDown className="h-4 w-4" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.18s' }} />
                            </button>
                        )}
                    />
                    <button
                        type="button"
                        onClick={() => navigate('/templates')}
                        className="rounded-2xl border px-6 py-3 text-sm font-medium transition-colors"
                        style={{ borderColor: brand.border, color: brand.primary, background: brand.white }}
                    >
                        Browse templates
                    </button>
                </div>
            </div>
        </div>
    );
}
