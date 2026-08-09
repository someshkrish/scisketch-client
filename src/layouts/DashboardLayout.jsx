import { Outlet } from 'react-router-dom';
import { TopNavBar } from '@/features/dashboard';

export default function DashboardLayout() {
    return (
        <div style={{
            height: '100vh',
            overflow: 'hidden',
            background: '#FAFAF8',
            fontFamily: 'Inter, sans-serif'
        }}>
            {/* Pinned Top Navigation remains mounted on route navigation */}
            <TopNavBar />
            <Outlet />
        </div>
    );
}
