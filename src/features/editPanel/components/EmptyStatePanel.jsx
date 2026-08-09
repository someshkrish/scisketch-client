import { Palette, Beaker, Minus, Square, Type } from "lucide-react";

const EmptyStatePanel = () => {
  return (
    <div className="h-full flex flex-col items-center justify-center bg-white p-6 text-center select-none">
      <Palette size={48} className="text-gray-300 mb-4" />
      <h3 className="text-sm font-medium text-gray-500 mb-1">Select an element to edit</h3>
      <p className="text-xs text-gray-400 mb-8 max-w-[200px]">
        Click any shape, icon, or text on the canvas
      </p>

      <div className="grid grid-cols-2 gap-3 w-full">
        {/* Card 1 */}
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 flex items-center gap-2 transition hover:bg-gray-100 hover:border-gray-200">
          <Beaker size={16} className="text-gray-400 shrink-0" />
          <span className="text-xs text-gray-500 text-left leading-tight">Click a protein icon</span>
        </div>

        {/* Card 2 */}
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 flex items-center gap-2 transition hover:bg-gray-100 hover:border-gray-200">
          <Minus size={16} className="text-gray-400 shrink-0" />
          <span className="text-xs text-gray-500 text-left leading-tight">Draw a pathway line</span>
        </div>

        {/* Card 3 */}
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 flex items-center gap-2 transition hover:bg-gray-100 hover:border-gray-200">
          <Square size={16} className="text-gray-400 shrink-0" />
          <span className="text-xs text-gray-500 text-left leading-tight">Add a shape</span>
        </div>

        {/* Card 4 */}
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 flex items-center gap-2 transition hover:bg-gray-100 hover:border-gray-200">
          <Type size={16} className="text-gray-400 shrink-0" />
          <span className="text-xs text-gray-500 text-left leading-tight">Insert a text label</span>
        </div>
      </div>
    </div>
  );
};

export default EmptyStatePanel;
