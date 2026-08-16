import { useState } from 'react';
import { Component, ChevronDown, ChevronUp } from 'lucide-react';
import { tw } from '@/theme/colors';

// Phase 9c -- a small toggleable library panel over sceneGraph.symbols,
// click-to-place. Deliberately NOT another always-on fixed dock stacked at
// the bottom-right: that's exactly the crowded corner Salt already flagged
// (Layers panel overlapped by the zoom/menu bar) -- this lives top-left,
// clear of both, and opens on demand like the sidebar's own asset panels
// (IconsTemplatesPanel et al) rather than competing for the same real estate.
export default function SymbolsPanel({ symbols, onPlaceInstance }) {
  const [expanded, setExpanded] = useState(false);
  const list = Object.values(symbols || {});

  return (
    <div className="fixed top-20 left-4 z-40 w-56 bg-white/60 backdrop-blur-2xl border border-gray-200/50 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] overflow-hidden">
      <button
        className="w-full flex items-center justify-between px-3 h-9 text-sm text-gray-800 hover:bg-gray-100/60"
        onClick={() => setExpanded((v) => !v)}
      >
        <span className="flex items-center gap-1.5">
          <Component size={14} />
          Symbols{list.length ? ` (${list.length})` : ''}
        </span>
        {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>

      {expanded && (
        <div className="max-h-64 overflow-y-auto border-t border-gray-200/60 py-1 px-1">
          {list.length === 0 ? (
            <div className="px-3 py-4 text-xs text-gray-400 text-center">
              No symbols yet — select a group or multiple shapes and choose
              "Create symbol" from the right-click menu.
            </div>
          ) : (
            list.map((symbol) => (
              <button
                key={symbol.id}
                className={`w-full flex items-center justify-between gap-2 px-2 h-8 rounded-md text-left text-xs text-gray-700 hover:bg-gray-100 ${tw.hoverTextPrimary}`}
                onClick={() => onPlaceInstance(symbol.id)}
                title={`Place an instance of "${symbol.name}"`}
              >
                <span className="truncate">{symbol.name}</span>
                <span className="text-[10px] text-gray-400 shrink-0">rev {symbol.rev}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
