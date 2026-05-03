import './App.css'
import { Routes, Route, Navigate } from 'react-router-dom'
import SketchPage from './SketchPage';
import { DatasetUploadPage as GraphPage, DatasetAndGraphIllustrationPage } from '@/components';
import AuthPage from '@/AuthPage';
import ProtectedAppLayout from '@/auth/ProtectedAppLayout';
import { DashboardPage } from '@/dashboard';

function App() {
    return (
        <>
            <Routes>
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                <Route path="/login" element={<AuthPage />} />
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