import { useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ArrowRight, Loader2, Lock, Mail, UserCircle2 } from 'lucide-react';
import { FaGoogle, FaMicrosoft } from 'react-icons/fa';
import { SiZoho } from 'react-icons/si';
import { useAuth } from '@/auth/AuthContext';
import { brand } from '@/theme/colors';

const providerMeta = {
    google: {
        label: 'Google',
        icon: FaGoogle,
        className: 'text-[#DB4437]',
    },
    microsoft: {
        label: 'Microsoft',
        icon: FaMicrosoft,
        className: 'text-[#2563EB]',
    },
    zoho: {
        label: 'Zoho',
        icon: SiZoho,
        className: 'text-[#E42527]',
    },
};

export default function AuthPage() {
    const location = useLocation();
    const { status, providers, login, register } = useAuth();
    const [mode, setMode] = useState('login');
    const [form, setForm] = useState({ displayName: '', email: '', password: '' });
    const [error, setError] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const oauthStatus = useMemo(() => new URLSearchParams(location.search).get('status'), [location.search]);
    const oauthProvider = useMemo(() => new URLSearchParams(location.search).get('oauth'), [location.search]);

    if (status === 'authenticated') {
        return <Navigate to="/" replace />;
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
            className="min-h-screen px-6 py-8 md:px-10 lg:px-16"
            style={{
                background: 'linear-gradient(135deg, #F2F6F3 0%, #D9E7E0 42%, #EDF2E8 100%)',
            }}
        >
            <div className="grid min-h-[calc(100vh-4rem)] grid-cols-1 overflow-hidden rounded-[36px] bg-white shadow-[0_30px_120px_rgba(24,39,32,0.12)] lg:grid-cols-[1.1fr_0.9fr]">
                <section
                    className="relative overflow-hidden px-8 py-10 md:px-12 md:py-14"
                    style={{
                        background: `radial-gradient(circle at top left, ${brand.surfaceLight} 0%, #F6FAF7 40%, #EEF2EC 100%)`,
                    }}
                >
                    <div className="absolute inset-0 pointer-events-none">
                        <div className="absolute -left-20 top-10 h-72 w-72 rounded-full bg-[#B8DCC9]/40 blur-3xl" />
                        <div className="absolute bottom-0 right-0 h-80 w-80 rounded-full bg-[#D7E8DE]/55 blur-3xl" />
                    </div>

                    <div className="relative max-w-xl">
                        <div className="flex items-center gap-4">
                            <img src="/big%20logo%202.png" alt="SciSketch" className="h-16 w-16 object-contain" />
                            <div>
                                <div className="text-xs font-semibold uppercase tracking-[0.28em]" style={{ color: brand.accent }}>
                                    SciSketch
                                </div>
                                <h1 className="mt-2 text-4xl font-semibold leading-tight md:text-5xl" style={{ color: brand.primary }}>
                                    Sign in to keep your figures, proteins, and slides in one workspace.
                                </h1>
                            </div>
                        </div>

                        <p className="mt-8 max-w-lg text-base leading-7" style={{ color: '#56636B' }}>
                            Manual sign-in is live with bcrypt-hashed passwords and JWT session cookies. Google, Microsoft, and Zoho entry points are surfaced here and can be turned on once provider URLs and credentials are configured on the server.
                        </p>

                        <div className="mt-10 grid gap-4 sm:grid-cols-3">
                            <InsightCard title="Cookie JWT" text="All protected API routes validate the httpOnly session cookie in the Spring security filter." />
                            <InsightCard title="Bcrypt" text="Manual credentials are stored as bcrypt hashes, not plaintext." />
                            <InsightCard title="Provider-ready" text="Schema supports manual, Google, Microsoft, and Zoho identities per user." />
                        </div>
                    </div>
                </section>

                <section className="flex items-center justify-center px-6 py-10 md:px-10">
                    <div className="w-full max-w-md">
                        <div className="rounded-[28px] border border-black/5 bg-white p-6 shadow-[0_18px_60px_rgba(0,0,0,0.08)]">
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

                            <div className="mt-6">
                                <h2 className="text-2xl font-semibold" style={{ color: brand.primary }}>
                                    {submitLabel}
                                </h2>
                                <p className="mt-2 text-sm leading-6" style={{ color: '#64707A' }}>
                                    Use manual sign-in or start an external provider flow from the buttons below.
                                </p>
                            </div>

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
        </div>
    );
}

function InsightCard({ title, text }) {
    return (
        <div className="rounded-3xl border border-white/70 bg-white/70 p-4 shadow-[0_10px_30px_rgba(0,0,0,0.04)] backdrop-blur">
            <div className="text-sm font-semibold" style={{ color: brand.primary }}>
                {title}
            </div>
            <p className="mt-2 text-sm leading-6" style={{ color: '#62707A' }}>
                {text}
            </p>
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
