import './App.css'
import TopNav from "./components/TopBar.jsx";
import {CanvaSlide} from "./components/CanvaSlide.jsx";
import { useCallback, useRef, useState } from "react";

function IllustrationPage() {
    const [showRuler, setShowRuler] = useState(false);
    const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false });
    const historyHandlersRef = useRef({ undo: null, redo: null });

    const registerUndoRedoHandlers = useCallback((handlers) => {
        historyHandlersRef.current = handlers || { undo: null, redo: null };
    }, []);

    const handleUndo = useCallback(() => {
        historyHandlersRef.current?.undo?.();
    }, []);

    const handleRedo = useCallback(() => {
        historyHandlersRef.current?.redo?.();
    }, []);

    return (
        <div className="relative w-screen h-screen bg-gray-100 overflow-hidden">
            {/* Top Navigation */}
            <TopNav
                showRuler={showRuler}
                canUndo={historyState.canUndo}
                canRedo={historyState.canRedo}
                onUndo={handleUndo}
                onRedo={handleRedo}
            />

            {/* Slides Info */}
            <CanvaSlide 
                showRuler={showRuler} 
                setShowRuler={setShowRuler}
                onUndoRedoStateChange={setHistoryState}
                onRegisterUndoRedoHandlers={registerUndoRedoHandlers}
            />

        </div>
    );
}

export default IllustrationPage;
