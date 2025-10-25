import React, { useState } from "react";
import { Plus, Play } from "lucide-react";

const SlidesPanel = () => {
    const [isClicked, setIsClicked] = useState(false);

    return (
        <div className="absolute top-20 right-6 z-50 w-40 bg-white rounded-xl shadow-lg border border-gray-200">
            {/* Header with add + play */}
            <div className="flex items-center justify-between p-2">
                {/* Add button */}
                <button className="p-1 rounded-full hover:bg-gray-100">
                    <Plus size={16} />
                </button>

                {/* Play button */}
                <button
                    onClick={() => setIsClicked(true)}
                    onMouseUp={() => setTimeout(() => setIsClicked(false), 150)}
                    className={`p-1 rounded-full border transition ${
                        isClicked
                            ? "bg-teal-100 border-teal-400 text-teal-500 scale-95"
                            : "bg-teal-50 border-teal-400 text-teal-500 hover:bg-teal-100"
                    }`}
                >
                    <Play size={16} />
                </button>
            </div>

            {/* Divider */}
            <div className="border-t border-gray-200"></div>

            {/* Slides list */}
            <div className="p-2">
                <div className="mb-2">
                    <p className="text-sm text-gray-600">1 Untitled</p>
                    <div className="mt-1 h-20 rounded-md bg-gray-200"></div>
                </div>
            </div>
        </div>
    );
};

export default SlidesPanel;
