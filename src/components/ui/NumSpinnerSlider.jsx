export const NumSpinnerSlider = ({ label, value, min, max, step = 1, onChange }) => (
  <div className="grid grid-cols-[100px_1fr] items-center gap-3">
    <label className="text-gray-500 text-sm">{label}</label>
    <div className="flex items-center gap-2">
      <div className="flex items-center border border-gray-200 rounded h-8 overflow-hidden">
        <input
          type="number"
          value={value}
          step={step}
          min={min}
          max={max}
          onChange={(e) => {
             const val = e.target.value;
             // Allow empty state while typing
             if (val === "") {
               onChange("");
               return;
             }
             onChange(Math.min(Math.max(Number(val), min), max));
          }}
          className="w-12 text-center text-sm outline-none bg-transparent"
        />
        <div className="flex flex-col h-full border-l border-gray-200">
          <button 
             className="flex-1 px-1.5 hover:bg-gray-100 text-gray-400 text-[9px] leading-none" 
             onClick={() => onChange(Math.min(Number(value || 0) + step, max))}>
             ▲
          </button>
          <button 
             className="flex-1 px-1.5 hover:bg-gray-100 text-gray-400 text-[9px] leading-none border-t border-gray-200" 
             onClick={() => onChange(Math.max(Number(value || 0) - step, min))}>
             ▼
          </button>
        </div>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={Number(value || 0)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="flex-1 accent-blue-500"
      />
    </div>
  </div>
);
