import './App.css'
import { Routes, Route } from 'react-router-dom'
import { IllustrationPage } from '@/index';
import { DatasetUploadPage as GraphPage, DatasetAndGraphIllustrationPage } from '@/components';
import AuthPage from '@/AuthPage';
import ProtectedAppLayout from '@/auth/ProtectedAppLayout';

function App() {
    return (
        <>
            <Routes>
                <Route path="/login" element={<AuthPage />} />
                <Route element={<ProtectedAppLayout />}>
                    <Route path="/" element={<IllustrationPage />} />
                    <Route path="/upload" element={<GraphPage />} />
                    <Route path="/analysis" element={<DatasetAndGraphIllustrationPage />} />
                </Route>
            </Routes>
        </>
    );
}

export default App;
