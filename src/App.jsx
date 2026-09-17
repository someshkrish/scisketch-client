import './App.css'
import { Routes, Route } from 'react-router-dom'
import { AuthPage, SketchPage, DashboardPage, ExportRendererPage, TemplatesPage, LearningHubPage, StoragePage, SupportPage, AdminIconsPage, AdminIconEditorPage, AdminTemplatesPage, AdminUsersPage, WorkspacePickerPage, OrganizationSettingsPage, AccountSettingsPage, JoinRequestReviewPage, ShareLinkRedirectPage, LandingPage, VerifyPage } from '@/pages';
import { ProtectedAppLayout, DashboardLayout, DashboardSidebarLayout, AdminRoute, PublicLayout } from '@/layouts';
import { DatasetAndGraphIllustrationPage } from '@/features/dataset';

function App() {
    return (
        <>
            <Routes>
                <Route path="/login" element={<AuthPage />} />
                {/* Headless route for internal export microservice */}
                <Route path="/export-renderer" element={<ExportRendererPage />} />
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
        </>
    );
}

export default App;