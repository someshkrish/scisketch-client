import React, { useState } from "react";
import {
    Search,
    Upload,
    Type,
    ArrowRight,
    MoreHorizontal,
} from "lucide-react";
import { LuShapes } from "react-icons/lu";
import IconsTemplatesPanel from "./IconsTemplatesPanel"; // <-- your toolbar component

const Sidebar = ({showRuler, onAddShape}) => {
    const [activePanel, setActivePanel] = useState(null);

    const sidebarItems = [
        { icon: Search, label: "Search", id: "search" },
        { icon: Upload, label: "Uploads", id: "uploads" },
        { icon: Type, label: "Text", id: "text" },
        { icon: ArrowRight, label: "Lines", id: "lines" },
        { icon: LuShapes, label: "Shapes", id: "shapes" },
        { icon: MoreHorizontal, label: "More", id: "more" },
    ];

    return (
        <div className="absolute left-0 top-1/2 transform -translate-y-1/2 flex z-40">
            {/* Sidebar column */}
            <div className="
                w-16 
                bg-white/60 backdrop-blur-2xl 
                border-y border-r border-gray-200/50 
                rounded-r-2xl 
                shadow-[0_8px_30px_rgb(0,0,0,0.04)] 
                flex flex-col items-center 
                py-6 gap-5
            ">
                {sidebarItems.map((item, index) => (
                    <div
                        key={index}
                        className={`
                            flex flex-col items-center justify-center cursor-pointer group w-full 
                            ${item.color || "text-gray-900"}
                        `}
                        onClick={() =>
                            setActivePanel((prev) => (prev === item.id ? null : item.id))
                        }
                    >
                        <div className={`
                            p-2.5 rounded-xl transition-all duration-200 ease-out
                            group-hover:bg-[#2D4A3E] group-hover:text-[#EFF1E9] group-hover:scale-105
                            ${activePanel === item.id ? 'bg-[#2D4A3E] text-[#EFF1E9] shadow-sm ring-1 ring-[#2D4A3E]' : 'hover:shadow-sm'}
                        `}>
                            <item.icon
                                size={20}
                                strokeWidth={1.5}
                                className="transition-colors"
                            />
                        </div>
                        <span className="text-[10px] font-medium mt-1 text-gray-900 group-hover:text-[#2D4A3E] transition-colors">
                            {item.label}
                        </span>
                    </div>
                ))}
            </div>

            {/* Toolbar panel area */}
            {(activePanel === "search" || activePanel === "shapes" || activePanel === "lines") && (
                <IconsTemplatesPanel 
                    isOpen={true} 
                    onClose={() => setActivePanel(null)} 
                    onAddShape={onAddShape} 
                    category={activePanel === "search" ? "icons" : activePanel}
                />
            )}
        </div>
    );
};

export default Sidebar;
