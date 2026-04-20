import React from "react";
import {
    Type,
    AlignLeft,
    FileText,
    Image as ImageIcon,
    ArrowUpToLine,
    Subtitles,
    LayoutGrid,
    Space,
    PanelTop
} from "lucide-react";
import { brand } from '@/theme/colors';

const POSTER_COMPONENT_MIME = "application/x-scisketch-component";

const PosterSideBar = ({ showRuler, onAddSection, onAddContent, activeSlide }) => {
    const selectedId = activeSlide?.selectedIds?.[0]; // Assuming selection is in activeSlide or similar
    // Note: CanvasArea handles selection, but for the sidebar we might need it via context or props
    // For now, let's assume we can add content to a section if one is targeted.

    return (
        <div className={`absolute ${showRuler ? "left-6" : "left-3"} top-20 bottom-50 flex z-40`}>
            {/* Sidebar expanded panel */}
            <div className="
                w-[220px]
                bg-white/95 backdrop-blur-3xl 
                border-y border-r border-gray-200/50 
                rounded-xl
                shadow-[0_8px_30px_rgb(0,0,0,0.06)] 
                flex flex-col
                overflow-hidden
            ">
                <div className="px-4 py-2 border-b border-gray-100 flex items-center gap-2 text-gray-800">
                    <LayoutGrid size={16} className="text-emerald-800" strokeWidth={2.5} />
                    <span className="font-bold text-[14px]">Poster Components</span>
                </div>

                <div className="flex-1 overflow-y-auto px-4 py-3 hide-scrollbar flex flex-col gap-5">
                    
                    {/* Layout Group */}
                    <div className="flex flex-col gap-2">
                        <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400 pl-1">Layout</span>
                        <div className="grid grid-cols-2 gap-2">
                            <ToolButton icon={PanelTop} label="Title" componentType="title" />
                            <ToolButton icon={AlignLeft} label="Section" componentType="section" />
                        </div>
                    </div>

                    {/* Content Group */}
                    <div className="flex flex-col gap-2">
                        <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400 pl-1">Content</span>
                        <div className="grid grid-cols-2 gap-2">
                            <ToolButton icon={ArrowUpToLine} label="Header" />
                            <ToolButton icon={FileText} label="Text" />
                            <ToolButton icon={ImageIcon} label="Image" />
                            <ToolButton icon={Subtitles} label="Caption" />
                        </div>
                    </div>

                </div>
            </div>
        </div>
    );
};

function ToolButton({ icon: Icon, label, componentType }) {
    const handleDragStart = (e) => {
        if (!componentType) return;

        const payload = JSON.stringify({
            kind: "poster-component",
            componentType,
        });

        e.dataTransfer.setData(POSTER_COMPONENT_MIME, payload);
        e.dataTransfer.setData("application/json", payload);
        e.dataTransfer.effectAllowed = "copy";
    };

    return (
        <button 
            onClick={(e) => e.preventDefault()}
            draggable={Boolean(componentType)}
            onDragStart={handleDragStart}
            className="
            flex flex-col items-center justify-center gap-1.5 p-3
            bg-[#F4F7F5] hover:bg-[#EAF1EC] 
            text-[#2A3F34] hover:text-[#18261F]
            rounded-lg transition-all w-full border border-gray-200/60 cursor-pointer
            hover:shadow-sm
        ">
            <Icon size={18} strokeWidth={2} />
            <span className="text-[10px] font-semibold">{label}</span>
        </button>
    );
}

export default PosterSideBar;
