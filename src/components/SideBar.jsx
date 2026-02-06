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
        { icon: Search, label: "Search", id: "search", color: "text-teal-500" },
        { icon: Upload, label: "Uploads", id: "uploads" },
        { icon: Type, label: "Text", id: "text" },
        { icon: ArrowRight, label: "Lines", id: "lines" },
        { icon: LuShapes, label: "Shapes", id: "shapes" },
        { icon: MoreHorizontal, label: "More", id: "more" },
    ];

    return (
        <div className={`absolute ${showRuler ? "left-6" : "left-3"} top-1/2 transform -translate-y-1/2 flex z-40`}>
            {/* Sidebar column */}
            <div className="w-18 bg-gray-50 border border-gray-200 rounded-lg shadow-lg flex flex-col items-center py-2 space-y-4">
                {sidebarItems.map((item, index) => (
                    <div
                        key={index}
                        className={`flex flex-col items-center cursor-pointer group ${
                            item.color || "text-gray-600"
                        }`}
                        onClick={() =>
                            setActivePanel((prev) => (prev === item.id ? null : item.id))
                        }
                    >
                        <div className="p-2 rounded hover:bg-gray-200 transition-colors">
                            <item.icon
                                size={18}
                                className="group-hover:text-teal-500 transition-colors"
                            />
                        </div>
                        <span className="text-xs font-medium mt-1">{item.label}</span>
                    </div>
                ))}
            </div>

            {/* Toolbar panel area */}
            {activePanel === "search" && (
                <IconsTemplatesPanel 
                    isOpen={true} 
                    onClose={() => setActivePanel(null)} 
                    onAddShape={onAddShape} 
                />
            )}
        </div>
    );
};

export default Sidebar;
