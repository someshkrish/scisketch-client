import './App.css'
import TopNav from "./components/TopBar.jsx";
import {SlidesWrapper} from "./components/SlidesWrapper.jsx";
import SideBar from "./components/SideBar.jsx";
import {useState} from "react";

function App() {
    const [showRuler, setShowRuler] = useState(false);

    return (
        <div className="relative w-screen h-screen bg-gray-100 overflow-hidden">
            {/* Top Navigation */}
            <TopNav showRuler={showRuler}/>

            {/* Slides & Canva*/}
            <SlidesWrapper 
                showRuler={showRuler} 
                setShowRuler={setShowRuler}
            />

            {/* Sidebar with Tools */}
            <SideBar showRuler={showRuler}/>

        </div>
    );
}

export default App;