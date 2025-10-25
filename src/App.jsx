import './App.css'
import {useState} from "react";
import CanvasArea from "./components/CanvasArea.jsx";

function App() {
    const [zoomLevel, setZoomLevel] = useState(100);

    // Function to handle color changes from CanvasSettings
    const handleColorChange = (newColor) => {
        // Optional: do something with canvas background color here.
        // Currently we only keep it if needed later.
        console.debug('canvas color changed to', newColor);
    };

    return (
        <div className="relative w-screen h-screen bg-gray-100 overflow-hidden">
            <CanvasArea zoom={zoomLevel} setZoom={setZoomLevel} onColorChange={handleColorChange} />
        </div>
    );
}

export default App;