import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { ProfileMenu } from '@/components';
import { brand } from '@/theme/colors';

export default function ProtectedAppLayout() {
    const location = useLocation();
    const { status, profile } = useAuth();

    if (status === 'loading') {
        return (
            <div className="min-h-screen flex items-center justify-center" style={{ background: brand.surface }}>
                <div className="flex items-center gap-3 px-5 py-4 rounded-2xl bg-white shadow-[0_18px_60px_rgba(0,0,0,0.08)]">
                    <Loader2 className="w-5 h-5 animate-spin" style={{ color: brand.primary }} />
                    <span className="text-sm font-medium" style={{ color: brand.primary }}>
                        Restoring your session...
                    </span>
                </div>
            </div>
        );
    }

    if (status !== 'authenticated') {
        return <Navigate to="/login" replace state={{ from: location }} />;
    }

    return (
        <div className="relative min-h-screen">
            <Outlet />
            <ProfileMenu profile={profile} />
        </div>
    );
}
