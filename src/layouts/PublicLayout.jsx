import { Link, Outlet, useNavigate } from 'react-router-dom';
import { brand } from '@/theme/colors';
import { useI18n, LanguageSwitcher } from '@/features/i18n';

/** Chrome for unauthenticated surfaces (landing, public template gallery) --
 * a logo plus Sign in/Sign up, not the dashboard's TopNavBar (which assumes a
 * logged-in profile). Unlike ProtectedAppLayout this performs no auth check at
 * all -- it's deliberately reachable regardless of session state. */
export default function PublicLayout() {
    const navigate = useNavigate();
    const { t } = useI18n();

    return (
        <div className="min-h-screen" style={{ background: brand.surface }}>
            <header
                className="flex items-center justify-between px-6 py-4 md:px-10"
                style={{ background: brand.white, borderBottom: `1px solid ${brand.border}` }}
            >
                <Link to="/" className="flex items-center">
                    <img src="/big%20logo%202.png" alt="SciSketch" className="h-8 w-auto object-contain" />
                </Link>
                <div className="flex items-center gap-3">
                    <LanguageSwitcher />
                    <button
                        type="button"
                        onClick={() => navigate('/login')}
                        className="rounded-xl px-4 py-2 text-sm font-medium transition-colors"
                        style={{ color: brand.primary }}
                    >
                        {t('common.signIn')}
                    </button>
                    <button
                        type="button"
                        onClick={() => navigate('/login', { state: { mode: 'register' } })}
                        className="rounded-xl px-4 py-2 text-sm font-semibold transition-transform hover:-translate-y-0.5"
                        style={{ background: brand.primary, color: brand.white }}
                    >
                        {t('common.signUp')}
                    </button>
                </div>
            </header>
            <Outlet />
        </div>
    );
}
