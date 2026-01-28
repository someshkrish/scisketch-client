import './App.css'
import TopNav from "./components/TopBar.jsx";
import {SlidesWrapper} from "./components/SlidesWrapper.jsx";
import {CanvasSettings} from "./components/canva/CanvasSettings.jsx";
import SideBar from "./components/SideBar.jsx";
import {useState, useRef} from "react";
import {Sidebar} from "lucide-react";

function IllustrationPage() {
    const [canvasColor, setCanvasColor] = useState(null); // Manage canvas background color
    const [showRuler, setShowRuler] = useState(false);
    const [isCanvasSizeEditing, setIsCanvasSizeEditing] = useState(false);
    const [canvasSize, setCanvasSize] = useState({
        widthPx: 960,
        heightPx: 672,
        unit: "px",
        lockAspect: true
    });
    const [canvaSettingInputState, setCanvaSettingInputState] = useState({
        widthPx: 960,
        heightPx: 672
    });

    // Function to handle color changes from CanvasSettings
    const handleColorChange = (newColor) => {
        setCanvasColor(newColor);
    };

    return (
        <div className="relative w-screen h-screen bg-gray-100 overflow-hidden">
            {/* Top Navigation */}
            <TopNav showRuler={showRuler}/>

            {/* Canvas Settings */}
            <CanvasSettings 
                showRuler={showRuler} 
                onColorChange={handleColorChange} 
                canvasSize={canvasSize} 
                setCanvasSize={setCanvasSize}
                isCanvasSizeEditing={isCanvasSizeEditing}
                setIsCanvasSizeEditing={setIsCanvasSizeEditing} 
                canvaSettingInputState={canvaSettingInputState}
            />

            {/* Slides Info */}
            <SlidesWrapper 
                showRuler={showRuler} 
                setShowRuler={setShowRuler} 
                canvasSize={canvasSize} 
                setCanvasSize={setCanvasSize}
                isCanvasSizeEditing={isCanvasSizeEditing} 
                setCanvaSettingInputState={setCanvaSettingInputState}
            />

            {/* Sidebar with Tools */}
            <SideBar showRuler={showRuler}/>

        </div>
    );
}

export default IllustrationPage;