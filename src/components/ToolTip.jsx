export function Tooltip({ label, children }) {
  return (
    <div className="relative group inline-flex">
      {children}
      <span
        className="
          absolute bottom-full mb-2 left-1/2 -translate-x-1/2
          whitespace-nowrap
          bg-black text-white text-xs rounded px-2 py-1
          opacity-0 group-hover:opacity-100
          transition-opacity
          pointer-events-none
          z-50
        "
      >
        {label}
      </span>
    </div>
  );
}