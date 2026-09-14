import './App.css'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthPage, SketchPage, DashboardPage, ExportRendererPage, TemplatesPage, LearningHubPage, StoragePage, SupportPage, AdminIconsPage, AdminIconEditorPage, AdminTemplatesPage, AdminUsersPage, WorkspacePickerPage, OrganizationSettingsPage, JoinRequestReviewPage, ShareLinkRedirectPage } from '@/pages';
import { ProtectedAppLayout, DashboardLayout, DashboardSidebarLayout, AdminRoute } from '@/layouts';
import { DatasetUploadPage as GraphPage } from '@/features/graph';
import { DatasetAndGraphIllustrationPage } from '@/features/dataset';

function App() {
    return (
        <>
            <Routes>
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                <Route path="/login" element={<AuthPage />} />
                {/* Headless route for internal export microservice */}
                <Route path="/export-renderer" element={<ExportRendererPage />} />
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
                    <Route path="/illustration" element={<SketchPage />} />
                    <Route path="/poster" element={<SketchPage mode="poster" />} />
                    <Route path="/graph" element={<GraphPage />} />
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