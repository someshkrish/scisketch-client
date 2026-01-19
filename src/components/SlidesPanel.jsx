import React, { useState } from "react";
import { Plus, Play } from "lucide-react";
import SlideThumbnail from "./SlideThumbnail.jsx";

export default function SlidesPanel({
  slides,
  activeSlideId,
  onAdd,
  onSelect,
}) {
  const [isClicked, setIsClicked] = useState(false);

  return (
    <div className="fixed top-20 right-6 w-44 bg-white rounded-xl shadow-lg border border-gray-200 z-40">

      {/* Header */}
      <div className="flex items-center justify-between p-2">
        <button
          onClick={onAdd}
          className="p-1 rounded-full hover:bg-gray-100"
        >
          <Plus size={16} />
        </button>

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

      <div className="border-t border-gray-200" />

      {/* Slides */}
      <div className="p-1.5 space-y-1.5 max-h-[calc(94.5vh-160px)] overflow-y-auto">
        {slides.map((slide, index) => {
          const isActive = slide.id === activeSlideId;

          return (
            <div
              key={slide.id}
              onClick={() => onSelect(slide.id)}
              className={`relative rounded-lg border overflow-hidden cursor-pointer transition ${
                isActive
                  ? "border-[#4CAF8E] bg-[#2F8F6A]/10"
                  : "border-gray-300 hover:bg-gray-50"
              }`}
            >
              {/* Active accent strip */}
              {isActive && (
                <div className="absolute left-0 top-0 h-full w-1 bg-[#4CAF8E]" />
              )}

              {/* Slide header */}
              <div className="px-2 py-[2px] text-[11px] font-medium bg-gray-100 text-gray-700 flex justify-between items-center">
                <span>{slide.title ?? `Slide ${index + 1}`}</span>
                <span className="text-[10px] text-gray-500">Canvas</span>
              </div>

              {/* Canvas preview */}
              <div className="bg-gray-50 p-1">
                <div className="bg-white rounded shadow-sm overflow-hidden">
                  <SlideThumbnail slide={slide} scale={0.08} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}