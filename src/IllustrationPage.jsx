import './App.css'
import TopNav from "./components/TopBar.jsx";
import {CanvaSlide} from "./components/CanvaSlide.jsx";
import SideBar from "./components/SideBar.jsx";
import {useState} from "react";

function IllustrationPage() {
    const [showRuler, setShowRuler] = useState(false);

    return (
        <div className="relative w-screen h-screen bg-gray-100 overflow-hidden">
            {/* Top Navigation */}
            <TopNav showRuler={showRuler}/>

            {/* Slides Info */}
            <CanvaSlide 
                showRuler={showRuler} 
                setShowRuler={setShowRuler}
            />

            {/* Sidebar with Tools */}
            <SideBar showRuler={showRuler}/>

        </div>
    );
}

export default IllustrationPage;