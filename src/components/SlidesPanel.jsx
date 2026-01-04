import React, { useState } from "react";
import { Plus, Play } from "lucide-react";

export default function SlidesPanel({ slides, onAdd, onSelect }) {
    const [isClicked, setIsClicked] = useState(false);

    return (
        <div className="fixed top-20 right-6 w-40 bg-white rounded-xl shadow-lg border border-gray-200 z-40">

            {/* Header with add + play */}
            <div className="flex items-center justify-between p-2">

                {/* Add slide */}
                <button
                    onClick={onAdd}
                    className="p-1 rounded-full hover:bg-gray-100"
                >
                    <Plus size={16} />
                </button>

                {/* Play */}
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
                {slides.map((slide) => (
                    <div
                        key={slide.id}
                        onClick={() => onSelect(slide.id)}
                        className="mb-2 cursor-pointer"
                    >
                        <p className="text-sm text-gray-600">
                            {slide.title}
                        </p>

                        {/* Thumbnail placeholder */}
                        <div className="mt-1 h-20 rounded-md bg-gray-200 hover:bg-gray-300 transition"></div>
                    </div>
                ))}
            </div>
        </div>
    );
}
