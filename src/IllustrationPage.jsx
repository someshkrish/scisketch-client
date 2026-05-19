import './App.css';
import TopNav from "./components/TopBar.jsx";
import { CanvaSlide } from "./components/CanvaSlide.jsx";
import { useCallback, useRef, useState } from "react";
import ShortcutsHelp from "./components/ui/ShortcutsHelp.jsx";
import ExportModal from "./components/ExportModal.jsx";

function IllustrationPage() {
    const [showRuler, setShowRuler] = useState(false);
    const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false });
    const [illustrationName, setIllustrationName] = useState("Untitled Illustration");
    const [showExportModal, setShowExportModal] = useState(false);

    // Slides state mirrored up from CanvaSlide so ExportModal can show the slide list
    const [slides, setSlides] = useState([]);
    const [activeSlideId, setActiveSlideId] = useState(null);

    const historyHandlersRef   = useRef({ undo: null, redo: null });
    const fileNameHandlerRef   = useRef(null);
    const switchSlideHandlerRef = useRef(null); // ← registered by CanvaSlide
    const stageRef             = useRef(null);

    const registerUndoRedoHandlers = useCallback((handlers) => {
        historyHandlersRef.current = handlers || { undo: null, redo: null };
    }, []);

    const handleUndo = useCallback(() => { historyHandlersRef.current?.undo?.(); }, []);
    const handleRedo = useCallback(() => { historyHandlersRef.current?.redo?.(); }, []);

    const registerFileNameHandler = useCallback((handler) => {
        fileNameHandlerRef.current = handler || null;
    }, []);

    const handleFileNameChange = useCallback((name) => {
        fileNameHandlerRef.current?.(name);
    }, []);

    // Called by ExportModal to switch the active slide (so we can capture each one)
    const handleSwitchSlide = useCallback((id) => {
        switchSlideHandlerRef.current?.(id);
    }, []);

    return (
        <div className="relative w-screen h-screen bg-gray-100 overflow-hidden">
            <TopNav
                showRuler={showRuler}
                canUndo={historyState.canUndo}
                canRedo={historyState.canRedo}
                onUndo={handleUndo}
                onRedo={handleRedo}
                fileName={illustrationName}
                onFileNameChange={handleFileNameChange}
                onExport={() => setShowExportModal(true)}
            />

            <CanvaSlide
                showRuler={showRuler}
                setShowRuler={setShowRuler}
                onUndoRedoStateChange={setHistoryState}
                onRegisterUndoRedoHandlers={registerUndoRedoHandlers}
                onFileNameStateChange={setIllustrationName}
                onRegisterFileNameHandler={registerFileNameHandler}
                stageRef={stageRef}
                // Mirror slides state upward for ExportModal
                onSlidesChange={setSlides}
                onActiveSlideChange={setActiveSlideId}
                // Register a handler so ExportModal can programmatically switch slides
                onRegisterSwitchSlideHandler={(fn) => { switchSlideHandlerRef.current = fn; }}
            />

            <ShortcutsHelp showRuler={showRuler} />

            <ExportModal
                isOpen={showExportModal}
                onClose={() => setShowExportModal(false)}
                stageRef={stageRef}
                slides={slides}
                activeSlideId={activeSlideId}
                onSwitchSlide={handleSwitchSlide}
                illustrationName={illustrationName}
            />
        </div>
    );
}

export default IllustrationPage;