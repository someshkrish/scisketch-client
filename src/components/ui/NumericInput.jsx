import { ChevronUp, ChevronDown } from "lucide-react";
import { brand } from '@/theme/colors';

const STEP = 0.1;
const SHIFT_MULTIPLIER = 10;

export function NumericInput({
  value,
  onChange,
  min = 0,
  step = STEP
}) {
  const changeValue = (delta, e) => {
    const multiplier = e?.shiftKey ? SHIFT_MULTIPLIER : 1;

    const numericValue = parseFloat(value);
    if (Number.isNaN(numericValue)) return;

    const next = Number(
      (numericValue + delta * multiplier).toFixed(2)
    );

    onChange(Math.max(min, next));
  };

  return (
    <div className="relative w-24">
      <input
        type="number"
        value={value}
        step={step}
        onChange={(e) => onChange(e.target.value)}
        onWheel={(e) => e.currentTarget.blur()}
        className="
          w-full pr-6 px-2 py-1
          text-sm text-right text-gray-700
          border border-gray-300 rounded
          focus:outline-none focus:border-gray-300
        "
      />

      <div className="absolute right-1 top-1/2 -translate-y-1/2 flex flex-col">
        <button
          type="button"
          onClick={(e) => changeValue(step, e)}
          className="text-gray-500 hover:text-[color:var(--ni-accent)] leading-none"
          style={{ "--ni-accent": brand.accent }}
        >
          <ChevronUp size={12} />
        </button>
        <button
          type="button"
          onClick={(e) => changeValue(-step, e)}
          className="text-gray-500 hover:text-[color:var(--ni-accent)] leading-none"
          style={{ "--ni-accent": brand.accent }}
        >
          <ChevronDown size={12} />
        </button>
      </div>
    </div>
  );
}