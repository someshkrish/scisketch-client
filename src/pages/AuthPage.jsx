import { useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { copyFor } from '@/features/auth/signupReasons';
import { ArrowRight, Loader2, Lock, Mail, UserCircle2 } from 'lucide-react';
import { FaGoogle, FaMicrosoft } from 'react-icons/fa';
import { useAuth } from '@/features/auth';
import { brand } from '@/theme/colors';

const providerMeta = {
    google: {
        label: 'Google',
        icon: FaGoogle,
        className: 'text-[#6B8F78]',
    },
    microsoft: {
        label: 'Microsoft',
        icon: FaMicrosoft,
        className: 'text-[#6B8F78]',
    },
};

export default function AuthPage() {
    const location = useLocation();
    const { status, providers, login, register } = useAuth();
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

    if (status === 'authenticated') {
        return <Navigate to={location.state?.from ?? '/dashboard'} replace />;
    }


    const submitLabel = mode === 'login' ? 'Sign in' : 'Create account';

    const handleChange = (field) => (event) => {
        setForm(prev => ({ ...prev, [field]: event.target.value }));
    };

    const handleProviderLogin = (provider) => {
        window.location.href = `/api/auth/v1/oauth/${provider}/start`;
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        setError('');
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
            className="flex min-h-screen items-center justify-center px-6 py-8 md:px-10 lg:px-16"
            style={{
                background: 'linear-gradient(135deg, #F2F6F3 0%, #D9E7E0 42%, #EDF2E8 100%)',
            }}
        >
                <section className="w-full max-w-md mx-auto">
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
                                        {tab === 'login' ? 'Sign in' : 'Create account'}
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
                                    {copyFor(location.state.reason)}
                                </div>
                            )}

                            {oauthStatus === 'unconfigured' && oauthProvider && (
                                <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                                    {providerMeta[oauthProvider]?.label || oauthProvider} sign-in is visible in the UI but not yet configured on the backend.
                                </div>
                            )}

                            {error && (
                                <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                                    {error}
                                </div>
                            )}

                            <div className="mt-6 grid gap-3">
                                {Object.entries(providerMeta).map(([provider, meta]) => {
                                    const Icon = meta.icon;
                                    return (
                                        <button
                                            key={provider}
                                            type="button"
                                            onClick={() => handleProviderLogin(provider)}
                                            className="flex items-center justify-between rounded-2xl border px-4 py-3 text-sm font-medium transition-all hover:-translate-y-0.5 hover:shadow-[0_12px_35px_rgba(0,0,0,0.08)]"
                                            style={{
                                                borderColor: providers[provider]?.enabled ? brand.border : '#E6E7E8',
                                                color: brand.primary,
                                                background: providers[provider]?.enabled ? '#FFFFFF' : '#F8F8F7',
                                            }}
                                        >
                                            <span className="flex items-center gap-3">
                                                <Icon className={`h-4 w-4 ${meta.className}`} />
                                                Continue with {meta.label}
                                            </span>
                                            <span className="text-xs" style={{ color: providers[provider]?.enabled ? '#5A6872' : '#A1A9B0' }}>
                                                {providers[provider]?.enabled ? 'Enabled' : 'Configure'}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="my-6 flex items-center gap-3">
                                <div className="h-px flex-1 bg-slate-200" />
                                <span className="text-xs uppercase tracking-[0.25em] text-slate-400">or</span>
                                <div className="h-px flex-1 bg-slate-200" />
                            </div>

                            <form className="space-y-4" onSubmit={handleSubmit}>
                                {mode === 'register' && (
                                    <InputField
                                        icon={UserCircle2}
                                        placeholder="Your name"
                                        value={form.displayName}
                                        onChange={handleChange('displayName')}
                                    />
                                )}
                                <InputField
                                    icon={Mail}
                                    type="email"
                                    placeholder="Email address"
                                    value={form.email}
                                    onChange={handleChange('email')}
                                />
                                <InputField
                                    icon={Lock}
                                    type="password"
                                    placeholder="Password"
                                    value={form.password}
                                    onChange={handleChange('password')}
                                />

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
