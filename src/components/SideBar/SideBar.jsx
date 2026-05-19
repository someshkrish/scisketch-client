import React, { useState, useEffect } from "react";
import {
    Search,
    Upload,
    Type,
    ArrowRight,
    Star,
    MoreHorizontal,
    Pencil,
    Paintbrush,
    X,
} from "lucide-react";
import { LuShapes } from "react-icons/lu";
import IconsTemplatesPanel from "./IconsTemplatesPanel";
import { tw } from '../../theme/colors';

const Sidebar = ({ showRuler, onAddShape }) => {
    const [activePanel, setActivePanel] = useState(null);
    const [textModeActive, setTextModeActive] = useState(false);

    const sidebarItems = [
        { icon: Search, label: "Search", id: "search" },
        { icon: Upload, label: "Uploads", id: "uploads" },
        { icon: Type, label: "Text", id: "text" },
        { icon: ArrowRight, label: "Lines", id: "lines" },
        { icon: LuShapes, label: "Shapes", id: "shapes" },
        { icon: Star, label: "Favorites", id: "favorites" },
        { icon: MoreHorizontal, label: "More", id: "more" },
    ];

    const dispatchDrawMode = (mode) => {
        window.dispatchEvent(new CustomEvent('set-draw-mode', { detail: { mode } }));
        setActivePanel(null);
    };

    const handleItemClick = (item) => {
        if (item.id === 'text') {
            const next = !textModeActive;
            setTextModeActive(next);
            window.dispatchEvent(new CustomEvent('set-text-mode', { detail: { active: next } }));
            setActivePanel(null);
            return;
        }
        setTextModeActive(false);
        window.dispatchEvent(new CustomEvent('set-text-mode', { detail: { active: false } }));
        setActivePanel(prev => prev === item.id ? null : item.id);
    };

    // Sync text mode off when Escape triggers (listen for a custom event from canvas)
    useEffect(() => {
        const handler = (e) => {
            if (e.detail?.active === false) setTextModeActive(false);
        };
        window.addEventListener('set-text-mode', handler);
        return () => window.removeEventListener('set-text-mode', handler);
    }, []);

    return (
        <div className={`absolute ${showRuler ? "left-6" : "left-3"} top-1/2 transform -translate-y-1/2 flex z-40`}>
            {/* Sidebar column */}
            <div className="
                w-14 
                bg-white/60 backdrop-blur-2xl 
                border-y border-r border-gray-200/50 
                rounded-xl
                shadow-[0_8px_30px_rgb(0,0,0,0.04)] 
                flex flex-col items-center 
                py-2 gap-5
            ">
                {sidebarItems.map((item, index) => (
                    <div
                        key={index}
                        className={`
                            flex flex-col items-center justify-center cursor-pointer group w-full 
                            ${item.color || "text-gray-900"}
                        `}
                        onClick={() => handleItemClick(item)}
                    >
                        <div className={`
                            p-2.5 rounded-xl transition-all duration-200 ease-out
                            ${tw.groupHoverBgPrimary} ${tw.groupHoverTextSecondary} group-hover:scale-105
                            ${(item.id === 'text' ? textModeActive : activePanel === item.id) ? `${tw.bgPrimary} ${tw.textSecondary} shadow-sm ring-1 ${tw.ringPrimary}` : 'hover:shadow-sm'}
                        `}>
                            <item.icon
                                size={20}
                                strokeWidth={1.5}
                                className="transition-colors"
                            />
                        </div>
                        <span className={`text-[10px] font-medium text-gray-900 ${tw.groupHoverTextPrimary} transition-colors`}>
                            {item.label}
                        </span>
                    </div>
                ))}
            </div>

            {/* Toolbar panel area */}
            {(activePanel === "search" || activePanel === "shapes" || activePanel === "lines" || activePanel === "favorites") && (
                <IconsTemplatesPanel
                    isOpen={true}
                    onClose={() => setActivePanel(null)}
                    onAddShape={onAddShape}
                    category={activePanel === "search" ? "icons" : activePanel}
                />
            )}

            {/* More panel — Draw tools */}
            {activePanel === "more" && (
                <div className="absolute left-16 top-1/2 -translate-y-1/2 bg-white/95 backdrop-blur-xl rounded-xl shadow-xl border border-gray-200 p-3 w-44 z-30">
                    <div className="flex justify-between items-center mb-3">
                        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Draw Tools</span>
                        <button onClick={() => setActivePanel(null)} className="p-1 hover:bg-gray-100 rounded transition-colors">
                            <X size={14} className="text-gray-400"/>
                        </button>
                    </div>
                    {[
                        { icon: Pencil, label: 'Pencil', mode: 'pencil', hint: 'P', desc: 'Thin freehand stroke' },
                        { icon: Paintbrush, label: 'Brush', mode: 'brush', hint: 'B', desc: 'Thick brush stroke' },
                    ].map(tool => (
                        <button
                            key={tool.mode}
                            onClick={() => dispatchDrawMode(tool.mode)}
                            className="w-full flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-blue-50 hover:text-blue-600 text-gray-700 transition-colors group mb-1"
                            title={`${tool.label} (${tool.hint})`}
                        >
                            <div className="p-1.5 bg-gray-100 group-hover:bg-blue-100 rounded-lg transition-colors">
                                <tool.icon size={16} strokeWidth={1.5}/>
                            </div>
                            <div className="flex-1 text-left">
                                <div className="text-xs font-medium">{tool.label}</div>
                                <div className="text-[10px] text-gray-400 group-hover:text-blue-400">{tool.desc}</div>
                            </div>
                            <kbd className="text-[10px] bg-gray-100 text-gray-400 px-1 rounded">{tool.hint}</kbd>
                        </button>
                    ))}
                    <div className="mt-2 pt-2 border-t border-gray-100">
                        <p className="text-[10px] text-gray-400 text-center">Press <kbd className="bg-gray-100 px-1 rounded">Esc</kbd> to exit draw mode</p>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Sidebar;
