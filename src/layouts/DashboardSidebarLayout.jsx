import { Outlet } from 'react-router-dom';
import { SideNavBar } from '@/features/dashboard';

const SIDEBAR_WIDTH = '232px';
const SIDEBAR_LEFT = '16px';
const TOPBAR_HEIGHT = '64px';

/**
 * Second layout tier, nested inside DashboardLayout, for the routes that share the
 * folder/file SideNavBar (My files, Storage, Organization, the admin screens, the
 * join-request reviewer) -- as opposed to Community Templates or the Learning Hub,
 * which have their own left nav (or none) and stay direct children of DashboardLayout.
 *
 * Rendering SideNavBar and the offset <main> here, once, instead of inside every leaf
 * page means SideNavBar keeps its own state (fetched folders, collapsed width, open
 * dropdowns) across navigation between these routes instead of remounting on every
 * click -- the leaf pages below now render only their own content.
 */
export default function DashboardSidebarLayout() {
    return (
        <>
            <SideNavBar />
            <main style={{
                marginLeft: `calc(${SIDEBAR_LEFT} + ${SIDEBAR_WIDTH} + 24px)`,
                paddingTop: `calc(${TOPBAR_HEIGHT} + 32px)`,
                paddingRight: '32px',
                height: '100vh',
                boxSizing: 'border-box',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
            }}>
                <Outlet />
            </main>
        </>
    );
}
