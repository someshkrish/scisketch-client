import './App.css'
import { Routes, Route } from 'react-router-dom'
import { IllustrationPage } from '@/index';
import { DatasetUploadPage as GraphPage, DatasetAndGraphIllustrationPage } from '@/components';

function App() {
    return (
        <>
            <Routes>
                <Route path="/" element={<IllustrationPage />} />
                <Route path="/upload" element={<GraphPage />} />
                <Route path="/analysis" element={<DatasetAndGraphIllustrationPage />} />
            </Routes>
        </>
    );
}

export default App;