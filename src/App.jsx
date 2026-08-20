import './App.css'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthPage, SketchPage, DashboardPage, ExportRendererPage, TemplatesPage, LearningHubPage, StoragePage, AdminIconsPage, AdminIconEditorPage, AdminTemplatesPage, AdminUsersPage } from '@/pages';
import { ProtectedAppLayout, DashboardLayout, AdminRoute } from '@/layouts';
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
                    <Route element={<DashboardLayout />}>
                        <Route path="/dashboard" element={<DashboardPage />} />
                        <Route path="/dashboard/templates" element={<TemplatesPage />} />
                        <Route path="/dashboard/learn" element={<LearningHubPage />} />
                        <Route path="/dashboard/storage" element={<StoragePage />} />
                        <Route element={<AdminRoute />}>
                            <Route path="/dashboard/admin/icons" element={<AdminIconsPage />} />
                            <Route path="/dashboard/admin/templates" element={<AdminTemplatesPage />} />
                            <Route path="/dashboard/admin/users" element={<AdminUsersPage />} />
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