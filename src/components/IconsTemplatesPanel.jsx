import { useState } from "react";
import { Search, X, Star } from "lucide-react";

const IconsTemplatesPanel = ({ isOpen, onClose }) => {
    const [activeTab, setActiveTab] = useState("Templates");
    const [searchTerm, setSearchTerm] = useState("");

    const tabs = ["All", "Icons", "Templates"];

    if (!isOpen) return null;

    return (
        <div className="absolute left-24 top-1/2 -translate-y-1/2
                    bg-white rounded-lg shadow-xl w-80 h-[500px]
                    flex flex-col overflow-hidden border border-gray-200 z-30">
            {/* Header */}
            <div className="flex justify-between items-center p-3 border-b border-gray-200">
                <h2 className="text-sm font-semibold text-gray-900">
                    Icons and Templates
                </h2>
                <button
                    onClick={onClose}
                    className="p-1 hover:bg-gray-100 rounded transition-colors"
                >
                    <X size={18} className="text-gray-500" />
                </button>
            </div>

            {/* Search Bar */}
            <div className="p-3 border-b border-gray-200">
                <div className="relative">
                    <Search
                        size={16}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                    <input
                        type="text"
                        placeholder="Search"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-9 pr-3 py-1.5 border border-gray-200 rounded-md
                       focus:outline-none focus:ring-2 focus:ring-teal-500
                       focus:border-transparent text-sm"
                    />
                </div>
            </div>

            {/* Tabs */}
            <div className="flex items-center space-x-1 p-3 border-b border-gray-200">
                <button className="p-2 text-gray-400 hover:text-gray-600 transition-colors">
                    <Star size={16} />
                </button>
                {tabs.map((tab) => (
                    <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                            activeTab === tab
                                ? "bg-teal-100 text-teal-700 border border-teal-200"
                                : "text-gray-600 hover:text-gray-900 hover:bg-gray-50"
                        }`}
                    >
                        {tab}
                    </button>
                ))}
            </div>

            {/* Grid */}
            <div className="flex-1 p-3 overflow-y-auto">
                <div className="grid grid-cols-2 gap-2">
                    {Array.from({ length: 12 }, (_, i) => (
                        <div
                            key={i}
                            className="aspect-video border border-gray-200 rounded-md
                         hover:border-teal-300 hover:shadow-sm cursor-pointer
                         transition-all duration-150 bg-gray-50 hover:bg-gray-100"
                        />
                    ))}
                </div>
            </div>
        </div>
    );
};

export default IconsTemplatesPanel;
