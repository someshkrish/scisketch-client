import { useMemo, useState } from 'react';
import { LogOut, User2, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';
import { brand } from '@/theme/colors';

function getInitials(name) {
    if (!name) return 'SS';
    return name
        .split(/\s+/)
        .slice(0, 2)
        .map(part => part.charAt(0).toUpperCase())
        .join('');
}

export default function ProfileMenu({ profile }) {
    const navigate = useNavigate();
    const { logout } = useAuth();
    const [open, setOpen] = useState(false);

    const providerLabel = useMemo(() => {
        if (!profile?.providers?.length) return 'Manual';
        return profile.providers
            .map(provider => provider.charAt(0) + provider.slice(1).toLowerCase())
            .join(', ');
    }, [profile]);

    const handleLogout = async () => {
        setOpen(false);
        await logout();
        navigate('/login', { replace: true });
    };

    return (
        <div className="absolute top-5 right-5 z-[60]">
            <button
                type="button"
                onClick={() => setOpen(prev => !prev)}
                className="flex items-center gap-3 rounded-2xl bg-white/90 backdrop-blur-xl px-3 py-2 shadow-[0_18px_50px_rgba(0,0,0,0.12)] border border-white/70 hover:-translate-y-0.5 transition-transform"
            >
                <div
                    className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-semibold"
                    style={{
                        background: `linear-gradient(135deg, ${brand.primary} 0%, ${brand.accent} 100%)`,
                        color: brand.white,
                    }}
                >
                    {getInitials(profile?.displayName)}
                </div>
                <div className="text-left hidden sm:block">
                    <div className="text-sm font-semibold leading-none" style={{ color: brand.primary }}>
                        {profile?.displayName}
                    </div>
                    <div className="text-xs mt-1" style={{ color: '#5B6770' }}>
                        {profile?.email}
                    </div>
                </div>
            </button>

            {open && (
                <div
                    className="absolute right-0 mt-3 w-72 rounded-3xl bg-white border shadow-[0_24px_80px_rgba(0,0,0,0.16)] overflow-hidden"
                    style={{ borderColor: brand.border }}
                >
                    <div className="px-5 py-5" style={{ background: `linear-gradient(180deg, ${brand.surfaceLight} 0%, #FFFFFF 100%)` }}>
                        <div className="flex items-center gap-4">
                            <div
                                className="w-14 h-14 rounded-full flex items-center justify-center text-lg font-semibold"
                                style={{
                                    background: `linear-gradient(135deg, ${brand.primary} 0%, ${brand.accent} 100%)`,
                                    color: brand.white,
                                }}
                            >
                                {getInitials(profile?.displayName)}
                            </div>
                            <div>
                                <div className="text-sm font-semibold" style={{ color: brand.primary }}>
                                    {profile?.displayName}
                                </div>
                                <div className="text-xs mt-1" style={{ color: '#5B6770' }}>
                                    {profile?.email}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="px-5 py-4 space-y-3">
                        <div className="flex items-center gap-3 text-sm" style={{ color: '#45525C' }}>
                            <User2 className="w-4 h-4" />
                            <span>Signed in profile</span>
                        </div>
                        <div className="flex items-center gap-3 text-sm" style={{ color: '#45525C' }}>
                            <ShieldCheck className="w-4 h-4" />
                            <span>{providerLabel}</span>
                        </div>
                    </div>

                    <div className="px-4 pb-4">
                        <button
                            type="button"
                            onClick={handleLogout}
                            className="w-full flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold transition-colors"
                            style={{
                                background: brand.primary,
                                color: brand.white,
                            }}
                        >
                            <LogOut className="w-4 h-4" />
                            Sign out
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
