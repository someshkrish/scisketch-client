import { useEffect, useState } from "react";
import { AiOutlineCloudUpload } from "react-icons/ai";
import { IoMdRedo, IoMdUndo } from "react-icons/io";
import { MdOutlineMenu } from "react-icons/md";
import { Download } from "lucide-react";
import { Tooltip } from "./ui/ToolTip";

const DEFAULT_FILE_NAME = "Untitled Illustration";

export default function TopNav({
    showRuler,
    canUndo = false,
    canRedo = false,
    onUndo,
    onRedo,
    fileName = DEFAULT_FILE_NAME,
    onFileNameChange,
    onExport,
}) {
    const [isEditing, setIsEditing] = useState(false);
    const [draftFileName, setDraftFileName] = useState(fileName || DEFAULT_FILE_NAME);

    useEffect(() => {
        if (!isEditing) {
            setDraftFileName(fileName || DEFAULT_FILE_NAME);
        }
    }, [fileName, isEditing]);

    const commitFileName = () => {
        const nextName = (draftFileName || "").trim() || DEFAULT_FILE_NAME;
        setDraftFileName(nextName);
        onFileNameChange?.(nextName);
        setIsEditing(false);
    };

    const handleBlur = () => commitFileName();
    const handleKeyDown = (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            commitFileName();
            return;
        }
        if (e.key === "Escape") {
            setDraftFileName(fileName || DEFAULT_FILE_NAME);
            setIsEditing(false);
        }
    };

    return (
        <div className={`absolute ${showRuler ? "top-6" : "top-3"} ${showRuler ? "left-6" : "left-3"} right-3 flex items-center
                        bg-white/60 backdrop-blur-2xl shadow-[0_0_12px_0_rgba(0,0,0,0.15)]
                        rounded-xl px-3 py-1 z-40`}>

            {/* Left side */}
            <div className="flex items-center space-x-2">
                <button className="p-1.5 hover:bg-gray-100 rounded-full">
                    <MdOutlineMenu size={20} />
                </button>

                <img
                    src="/big%20logo%202.png"
                    alt="SCI Logo"
                    className="h-12 w-12 object-contain mr-2 -my-2"
                />
            </div>

            {/* Separator */}
            <div className="h-5 border-l border-gray-300 mx-4" />

            {/* Editable file name — Middle */}
            <div className="px-4">
                {isEditing ? (
                    <input
                        type="text"
                        value={draftFileName}
                        onChange={(e) => setDraftFileName(e.target.value)}
                        onBlur={handleBlur}
                        onKeyDown={handleKeyDown}
                        autoFocus
                        className="border-none outline-none bg-transparent text-gray-700 font-medium text-sm"
                    />
                ) : (
                    <span
                        onClick={() => {
                            setDraftFileName(fileName || DEFAULT_FILE_NAME);
                            setIsEditing(true);
                        }}
                        className="text-gray-700 font-medium text-sm cursor-text"
                    >
                        {fileName}
                    </span>
                )}
            </div>

            {/* Push right controls to the far right */}
            <div className="flex items-center space-x-2 ml-auto">
                <button className="p-1.5 hover:bg-gray-100 rounded-full">
                    <AiOutlineCloudUpload size={20} />
                </button>

                <div className="h-5 border-l border-gray-300 mx-1" />

                <Tooltip label="Undo">
                    <button
                        onClick={onUndo}
                        disabled={!canUndo}
                        className={`p-1.5 rounded-full ${
                            canUndo ? "hover:bg-gray-100 text-gray-700" : "text-gray-300 cursor-not-allowed"
                        }`}
                    >
                        <IoMdUndo size={20} />
                    </button>
                </Tooltip>

                <Tooltip label="Redo">
                    <button
                        onClick={onRedo}
                        disabled={!canRedo}
                        className={`p-1.5 rounded-full ${
                            canRedo ? "hover:bg-gray-100 text-gray-700" : "text-gray-300 cursor-not-allowed"
                        }`}
                    >
                        <IoMdRedo size={20} />
                    </button>
                </Tooltip>

                <div className="h-5 border-l border-gray-300 mx-1" />

                {/* Export button */}
                <Tooltip label="Export for Publication">
                    <button
                        onClick={onExport}
                        className="flex items-center gap-2 h-8 px-4 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-sm font-semibold rounded-lg transition-colors shadow-sm"
                    >
                        <Download size={15} />
                        Export
                    </button>
                </Tooltip>
            </div>
        </div>
    );
}