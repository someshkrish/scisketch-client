import './App.css'
import TopNav from "./components/TopBar.jsx";
import {CanvaSlide} from "./components/CanvaSlide.jsx";
import { useCallback, useRef, useState } from "react";
import ShortcutsHelp from "./components/ui/ShortcutsHelp.jsx";

function IllustrationPage() {
    const [showRuler, setShowRuler] = useState(false);
    const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false });
    const [illustrationName, setIllustrationName] = useState("Untitled Illustration");
    const historyHandlersRef = useRef({ undo: null, redo: null });
    const fileNameHandlerRef = useRef(null);

    const registerUndoRedoHandlers = useCallback((handlers) => {
        historyHandlersRef.current = handlers || { undo: null, redo: null };
    }, []);

    const handleUndo = useCallback(() => {
        historyHandlersRef.current?.undo?.();
    }, []);

    const handleRedo = useCallback(() => {
        historyHandlersRef.current?.redo?.();
    }, []);

    const registerFileNameHandler = useCallback((handler) => {
        fileNameHandlerRef.current = handler || null;
    }, []);

    const handleFileNameChange = useCallback((name) => {
        fileNameHandlerRef.current?.(name);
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
                fileName={illustrationName}
                onFileNameChange={handleFileNameChange}
            />

            {/* Slides Info */}
            <CanvaSlide 
                showRuler={showRuler} 
                setShowRuler={setShowRuler}
                onUndoRedoStateChange={setHistoryState}
                onRegisterUndoRedoHandlers={registerUndoRedoHandlers}
                onFileNameStateChange={setIllustrationName}
                onRegisterFileNameHandler={registerFileNameHandler}
            />

            <ShortcutsHelp showRuler={showRuler} />

        </div>
    );
}

export default IllustrationPage;
