import { useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { keyFor } from '@/features/auth/signupReasons';
import { ArrowRight, Loader2, Lock, Mail, UserCircle2 } from 'lucide-react';
import { useAuth } from '@/features/auth';
import { rememberPostLoginDestination } from '@/features/auth/postLoginDestination';
import { evaluatePassword, strengthLabelKey, PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH } from '@/features/auth/passwordPolicy';
import { useI18n } from '@/features/i18n';
import SocialLoginButtons, { providerLabel } from '@/features/auth/components/SocialLoginButtons';
import { PasswordStrengthMeter } from '@/components/ui';
import { brand } from '@/theme/colors';

export default function AuthPage() {
    const location = useLocation();
    const { status, providers, login, register } = useAuth();
    const { t } = useI18n();
    // A caller can steer this page via location.state: `from` (where to return to on
    // success -- e.g. an anonymous editor draft's URL), `mode: 'register'` (open on the
    // Create account tab instead of the default Sign in), and `reason` (a short key into
    // signupReasons.js explaining why signup was requested, shown as a banner). All three
    // are optional -- a plain, un-steered `/login` visit behaves exactly as before.
    const initialMode = location.state?.mode === 'register' ? 'register' : 'login';
    const [mode, setMode] = useState(initialMode);
    const [form, setForm] = useState({ displayName: '', email: '', password: '' });
    const [error, setError] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const oauthStatus = useMemo(() => new URLSearchParams(location.search).get('status'), [location.search]);
    const oauthProvider = useMemo(() => new URLSearchParams(location.search).get('oauth'), [location.search]);
    const passwordCheck = useMemo(
        () => evaluatePassword(form.password, { email: form.email, displayName: form.displayName }),
        [form.password, form.email, form.displayName]
    );

    if (status === 'authenticated') {
        return <Navigate to={location.state?.from ?? '/dashboard'} replace />;
    }


    const submitLabel = mode === 'login' ? t('common.signIn') : t('auth.createAccount');

    const handleChange = (field) => (event) => {
        setForm(prev => ({ ...prev, [field]: event.target.value }));
    };

    const handleProviderLogin = (provider) => {
        // Social sign-in leaves the app and returns to /dashboard; keep a pending OAuth consent request.
        rememberPostLoginDestination(location.state?.from);
        window.location.href = `/api/auth/v1/oauth/${provider}/start`;
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        setError('');

        if (mode === 'register' && !passwordCheck.valid) {
            setError(t(`auth.password.error.${passwordCheck.errorCodes[0]}`, { min: PASSWORD_MIN_LENGTH, max: PASSWORD_MAX_LENGTH }));
            return;
        }

        setIsSubmitting(true);
        try {
            if (mode === 'login') {
                await login({ email: form.email, password: form.password });
            } else {
                await register({
                    displayName: form.displayName,
                    email: form.email,
                    password: form.password,
                });
            }
        } catch (submitError) {
            setError(submitError.message);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div
            className="relative flex min-h-screen items-center justify-center overflow-hidden px-6 py-8 md:px-10 lg:px-16"
            style={{
                background: 'linear-gradient(135deg, #F2F6F3 0%, #D9E7E0 42%, #EDF2E8 100%)',
            }}
        >
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                        backgroundImage: [
                            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220' viewBox='0 0 220 220'%3E%3Cg fill='none' stroke='%232D4A3E' stroke-opacity='0.06' stroke-width='1'%3E%3Cpath d='M0 110 L110 0 L220 110 L110 220 Z'/%3E%3Cpath d='M110 0 L220 110 L110 220 L0 110 Z' transform='translate(0 0) scale(0.55)' transform-origin='110 110'/%3E%3C/g%3E%3C/svg%3E\")",
                            'radial-gradient(circle at 12% 15%, rgba(47,143,106,0.16) 0%, rgba(47,143,106,0) 55%)',
                            'radial-gradient(circle at 88% 20%, rgba(45,74,62,0.14) 0%, rgba(45,74,62,0) 50%)',
                            'radial-gradient(circle at 85% 85%, rgba(76,175,142,0.18) 0%, rgba(76,175,142,0) 55%)',
                            'radial-gradient(circle at 8% 90%, rgba(45,74,62,0.12) 0%, rgba(45,74,62,0) 50%)',
                        ].join(', '),
                        backgroundSize: '220px 220px, auto, auto, auto, auto',
                        backgroundRepeat: 'repeat, no-repeat, no-repeat, no-repeat, no-repeat',
                    }}
                />
                <section className="relative w-full max-w-md mx-auto">
                    <div className="w-full max-w-md">
                        <div className="rounded-[28px] border border-black/5 bg-white p-6 shadow-[0_18px_60px_rgba(0,0,0,0.08)]">
                            <div className="flex justify-between items-center">
                                <div className="inline-flex rounded-2xl p-1" style={{ background: brand.secondary }}>
                                    {['login', 'register'].map(tab => (
                                    <button
                                        key={tab}
                                        type="button"
                                        onClick={() => {
                                            setMode(tab);
                                            setError('');
                                        }}
                                        className="rounded-2xl px-4 py-2 text-sm font-medium transition-colors"
                                        style={{
                                            background: mode === tab ? brand.white : 'transparent',
                                            color: mode === tab ? brand.primary : '#64707A',
                                        }}
                                    >
                                        {tab === 'login' ? t('common.signIn') : t('auth.createAccount')}
                                    </button>
                                ))}
                                </div>
                                <img src="/big%20logo%202.png" alt="SciSketch Logo" className="h-9 w-28 object-contain" />
                            </div>

                            <div className="mt-6">
                                <h2 className="text-2xl font-semibold" style={{ color: brand.primary }}>
                                    {submitLabel}
                                </h2>
                            </div>

                            {location.state?.reason && (
                                <div className="mt-5 rounded-2xl border px-4 py-3 text-sm" style={{ borderColor: brand.border, background: brand.secondary, color: brand.primary }}>
                                    {t(keyFor(location.state.reason))}
                                </div>
                            )}

                            {oauthStatus === 'unconfigured' && oauthProvider && (
                                <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                                    {t('auth.oauthUnconfigured', { provider: providerLabel(oauthProvider) })}
                                </div>
                            )}

                            {error && (
                                <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                                    {error}
                                </div>
                            )}

                            <div className="mt-6">
                                <SocialLoginButtons providers={providers} onSelect={handleProviderLogin} />
                            </div>

                            <div className="my-6 flex items-center gap-3">
                                <div className="h-px flex-1 bg-slate-200" />
                                <span className="text-xs uppercase tracking-[0.25em] text-slate-400">{t('common.or')}</span>
                                <div className="h-px flex-1 bg-slate-200" />
                            </div>

                            <form className="space-y-4" onSubmit={handleSubmit}>
                                {mode === 'register' && (
                                    <InputField
                                        icon={UserCircle2}
                                        placeholder={t('auth.yourName')}
                                        value={form.displayName}
                                        onChange={handleChange('displayName')}
                                    />
                                )}
                                <InputField
                                    icon={Mail}
                                    type="email"
                                    placeholder={t('auth.emailAddress')}
                                    value={form.email}
                                    onChange={handleChange('email')}
                                />
                                <InputField
                                    icon={Lock}
                                    type="password"
                                    placeholder={t('auth.password')}
                                    value={form.password}
                                    onChange={handleChange('password')}
                                />
                                {mode === 'register' && form.password && (
                                    <PasswordStrengthMeter
                                        score={passwordCheck.score}
                                        label={t(strengthLabelKey(passwordCheck.score))}
                                    />
                                )}

                                <button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-70"
                                    style={{ background: brand.primary, color: brand.white }}
                                >
                                    {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                                    {submitLabel}
                                </button>
                            </form>
                        </div>
                    </div>
                </section>
        </div>
    );
}

function InputField({ icon, type = 'text', ...props }) {
    const IconComponent = icon;

    return (
        <label className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 focus-within:border-slate-300 focus-within:bg-white">
            <IconComponent className="h-4 w-4 text-slate-400" />
            <input
                {...props}
                type={type}
                required
                className="w-full bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
            />
        </label>
    );
}
