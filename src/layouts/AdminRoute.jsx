import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '@/features/auth';

/**
 * Gates admin-only routes on top of ProtectedAppLayout's authentication check.
 * Runs strictly after that check (nested inside it), so `profile` is already
 * populated by the time this renders — no separate loading state needed.
 */
export default function AdminRoute() {
    const { profile } = useAuth();

    if (profile?.role !== 'ADMIN') {
        return <Navigate to="/dashboard" replace />;
    }

    return <Outlet />;
}
