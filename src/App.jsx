import './App.css'
import TopNav from "./components/TopBar.jsx";
import {SlidesInfo} from "./components/SlidesInfo.jsx";
import {CanvasSettings} from "./components/CanvasSettings.jsx";
import SideBar from "./components/SideBar.jsx";
import CanvasArea from "./components/CanvasArea.jsx";
import SlidesPanel from "./components/SlidesPanel.jsx";
import ZoomSlider from "./components/ZoomSlider.jsx";
import {useState} from "react";
import {Sidebar} from "lucide-react";

function App() {
    const [zoomLevel, setZoomLevel] = useState(100); // Manage zoom state
    const [canvasColor, setCanvasColor] = useState(null); // Manage canvas background color

    // Function to handle zoom changes from ZoomSlider
    const handleZoomChange = (newZoom) => {
        setZoomLevel(newZoom);
    };

    // Function to handle color changes from CanvasSettings
    const handleColorChange = (newColor) => {
        setCanvasColor(newColor);
    };

    return (
        <div className="relative w-screen h-screen bg-gray-100 overflow-hidden">
            {/* Top Navigation */}
            <TopNav />

            {/* Canvas Settings */}
            <CanvasSettings onColorChange={handleColorChange} />

            {/* Slides Info */}
            <SlidesInfo />

            {/* Sidebar with Tools */}
            <SideBar />

            {/* Slides Panel */}
            <SlidesPanel />

            {/* Main Canvas Area */}
            <CanvasArea zoomLevel={zoomLevel} canvasColor={canvasColor} />

            {/* Zoom Slider */}
            <ZoomSlider onZoomChange={handleZoomChange} />
        </div>
    );
}

export default App;