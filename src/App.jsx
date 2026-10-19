import './App.css'
import { lazy, Suspense } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { PageLoader, ErrorBoundary } from '@/components/ui';
import AuthPage from '@/pages/AuthPage';
import LandingPage from '@/pages/LandingPage';
import { ProtectedAppLayout, DashboardLayout, DashboardSidebarLayout, AdminRoute, PublicLayout } from '@/layouts';

// Route-level code splitting: auth + landing stay in the entry chunk (first paint for
// signed-out visitors); every other page -- notably the editors, which pull in Konva,
// Mol*, jsPDF etc. -- loads on navigation. Import from the page file, not the '@/pages'
// barrel, or webpack keeps the page in the entry chunk.
const SketchPage = lazy(() => import('@/pages/SketchPage'));
const DashboardPage = lazy(() => import('@/pages/DashboardPage'));
const ExportRendererPage = lazy(() => import('@/pages/ExportRendererPage').then((m) => ({ default: m.ExportRendererPage })));
const ProteinRendererPage = lazy(() => import('@/pages/ProteinRendererPage').then((m) => ({ default: m.ProteinRendererPage })));
const TemplatesPage = lazy(() => import('@/pages/TemplatesPage'));
const LearningHubPage = lazy(() => import('@/pages/LearningHubPage'));
const StoragePage = lazy(() => import('@/pages/StoragePage'));
const SupportPage = lazy(() => import('@/pages/SupportPage'));
const AdminIconsPage = lazy(() => import('@/pages/AdminIconsPage'));
const AdminIconEditorPage = lazy(() => import('@/pages/AdminIconEditorPage'));
const AdminTemplatesPage = lazy(() => import('@/pages/AdminTemplatesPage'));
const AdminUsersPage = lazy(() => import('@/pages/AdminUsersPage'));
const WorkspacePickerPage = lazy(() => import('@/pages/WorkspacePickerPage'));
const OrganizationSettingsPage = lazy(() => import('@/pages/OrganizationSettingsPage'));
const AccountSettingsPage = lazy(() => import('@/pages/AccountSettingsPage'));
const JoinRequestReviewPage = lazy(() => import('@/pages/JoinRequestReviewPage'));
const ShareLinkRedirectPage = lazy(() => import('@/pages/ShareLinkRedirectPage'));
const VerifyPage = lazy(() => import('@/pages/VerifyPage'));
const OAuthConsentPage = lazy(() => import('@/features/oauth/OAuthConsentPage'));
const NotesPage = lazy(() => import('@/features/notes/NotesPage'));
const DatasetAndGraphIllustrationPage = lazy(() => import('@/features/dataset/components/DatasetAndGraphIllustrationPage'));

function App() {
    const { pathname } = useLocation();
    return (
        <ErrorBoundary resetKey={pathname}>
        <Suspense fallback={<PageLoader />}>
            <Routes>
                <Route path="/login" element={<AuthPage />} />
                {/* Headless route for internal export microservice */}
                <Route path="/export-renderer" element={<ExportRendererPage />} />
                {/* Headless route the platform service drives to draw a PDB structure (MCP protein tools) */}
                <Route path="/protein-renderer" element={<ProteinRendererPage />} />
                {/* Public verification page -- no chrome, no auth check, reachable by anyone
                    with the link (e.g. cited in a paper). See PublishController.getVerification. */}
                <Route path="/verify/:publishedSketchId" element={<VerifyPage />} />
                {/* Unauthenticated funnel: landing + public template gallery under the lightweight
                    PublicLayout (logo + Sign in/Sign up), and the illustration/poster editor itself
                    reachable pre-signup -- SketchPage branches its own behavior on auth status
                    (see its isAnonymous handling) rather than being duplicated as a separate route. */}
                <Route element={<PublicLayout />}>
                    <Route path="/" element={<LandingPage />} />
                    <Route path="/templates" element={<TemplatesPage />} />
                </Route>
                <Route path="/illustration" element={<SketchPage />} />
                <Route path="/poster" element={<SketchPage mode="poster" />} />
                <Route element={<ProtectedAppLayout />}>
                    {/* No DashboardLayout chrome — a pre-app entry screen, same spirit as /login */}
                    <Route path="/workspaces" element={<WorkspacePickerPage />} />
                    {/* OAuth consent: an app (extension, Claude, ChatGPT...) asks to use the account. */}
                    <Route path="/oauth/authorize" element={<OAuthConsentPage />} />
                    {/* Share-link landing -- resolves the token then immediately redirects,
                        so it needs no dashboard chrome of its own either. */}
                    <Route path="/l/:token" element={<ShareLinkRedirectPage />} />
                    <Route element={<DashboardLayout />}>
                        <Route path="/dashboard/templates" element={<TemplatesPage />} />
                        <Route path="/dashboard/learn" element={<LearningHubPage />} />
                        {/* Second layout tier: only these routes share the folder/file
                            SideNavBar, so it (and its offset <main>) mounts once here rather
                            than inside every page below — Templates/Learning Hub above have
                            their own chrome and stay outside this tier. */}
                        <Route element={<DashboardSidebarLayout />}>
                            <Route path="/dashboard" element={<DashboardPage />} />
                            <Route path="/dashboard/storage" element={<StoragePage />} />
                            <Route path="/dashboard/notes" element={<NotesPage />} />
                            <Route path="/dashboard/support" element={<SupportPage />} />
                            <Route path="/dashboard/organization" element={<OrganizationSettingsPage />} />
                            <Route path="/dashboard/account" element={<AccountSettingsPage />} />
                            {/* Reached via a notification's "Review" link — renders inside the same
                                dashboard chrome (sidebar/topbar), not a standalone page. */}
                            <Route path="/organizations/:orgId/join-requests/:requestId" element={<JoinRequestReviewPage />} />
                            <Route element={<AdminRoute />}>
                                <Route path="/dashboard/admin/icons" element={<AdminIconsPage />} />
                                <Route path="/dashboard/admin/templates" element={<AdminTemplatesPage />} />
                                <Route path="/dashboard/admin/users" element={<AdminUsersPage />} />
                            </Route>
                        </Route>
                    </Route>
                    {/* No standalone /graph upload page -- creating a graph mints a sketch
                        directly and lands here (see navConfig.js's graph command / SideNavBar's
                        CREATE_MENU handling), since this page already has its own complete
                        "add a dataset" empty state for a brand-new, dataset-less project. */}
                    <Route path="/analysis" element={<DatasetAndGraphIllustrationPage />} />
                    <Route element={<AdminRoute />}>
                        <Route path="/dashboard/admin/icons/new" element={<AdminIconEditorPage />} />
                    </Route>
                </Route>
            </Routes>
        </Suspense>
        </ErrorBoundary>
    );
}

export default App;