import './App.css'
import { Routes, Route } from 'react-router-dom'
import IllustrationPage from './IllustrationPage.jsx';
import GraphPage from './components/DatasetUploadPage.jsx';
import DatasetAndGraphIllustrationPage from './components/DatasetAndGraphIllustrationPage.jsx';

function App() {
    return (
        <>
            <Routes>
                <Route path="/" element={<IllustrationPage />} />
                <Route path="/upload" element={<DatasetAndGraphIllustrationPage />} />
            </Routes>
        </>
    );
}

export default App;