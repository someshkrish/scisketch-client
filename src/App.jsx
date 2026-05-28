import './App.css'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthPage, SketchPage, DashboardPage, ExportRendererPage } from '@/pages';
import { ProtectedAppLayout } from '@/layouts';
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
                    <Route path="/dashboard" element={<DashboardPage />} />
                    <Route path="/illustration" element={<SketchPage />} />
                    <Route path="/poster" element={<SketchPage mode="poster" />} />
                    <Route path="/graph" element={<GraphPage />} />
                    <Route path="/analysis" element={<DatasetAndGraphIllustrationPage />} />
                </Route>
            </Routes>
        </>
    );
}

export default App;