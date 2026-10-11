import { useRef, useState } from 'react';
import { Component, ChevronDown, ChevronUp, Download, Upload, Pencil } from 'lucide-react';
import { tw } from '@/theme/colors';
import { useI18n } from '@/features/i18n';

// Phase 9c -- a small toggleable library panel over sceneGraph.symbols,
// click-to-place. Deliberately NOT another always-on fixed dock stacked at
// the bottom-right: that's exactly the crowded corner Salt already flagged
// (Layers panel overlapped by the zoom/menu bar) -- this lives top-left,
// clear of both, and opens on demand like the sidebar's own asset panels
// (IconsTemplatesPanel et al) rather than competing for the same real estate.
export default function SymbolsPanel({ symbols, onPlaceInstance, onPublishIcon, onImportIcon, onRenameSymbol }) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState('');
  const fileInputRef = useRef(null);
  const list = Object.values(symbols || {});

  const startEditing = (symbol) => { setDraft(symbol.name); setEditingId(symbol.id); };
  const commitEditing = () => {
    const trimmed = draft.trim();
    if (trimmed && editingId) onRenameSymbol(editingId, trimmed);
    setEditingId(null);
  };

  // Phase 9f -- read the picked file as text, parse, hand off to the caller;
  // any bad/foreign JSON just gets rejected by importIconArtifact's own
  // format check (returns null), not caught here.
  const handleFileSelected = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        onImportIcon(JSON.parse(reader.result));
      } catch {
        // Malformed JSON -- nothing to import, nothing to report; the file
        // picker itself is the only feedback surface this action has.
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed top-20 left-20 z-40 w-56 bg-white/60 backdrop-blur-2xl border border-gray-200/50 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] overflow-hidden">
      <input ref={fileInputRef} type="file" accept="application/json" className="hidden" onChange={handleFileSelected} />
      <div className="w-full flex items-center justify-between px-1.5 h-9">
        <button
          className="flex-1 flex items-center gap-1.5 px-1.5 h-full text-sm text-gray-800 hover:bg-gray-100/60 rounded-md"
          onClick={() => setExpanded((v) => !v)}
        >
          <Component size={14} />
          {t('sketch.symbolsPanel.title')}{list.length ? ` (${list.length})` : ''}
          <span className="ml-auto flex items-center">
            {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </span>
        </button>
        <button
          className="w-7 h-7 shrink-0 flex items-center justify-center rounded-md text-gray-500 hover:bg-gray-100/60 hover:text-gray-800"
          title={t('sketch.symbolsPanel.importIcon')}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={14} />
        </button>
      </div>

      {expanded && (
        <div className="max-h-64 overflow-y-auto border-t border-gray-200/60 py-1 px-1">
          {list.length === 0 ? (
            <div className="px-3 py-4 text-xs text-gray-400 text-center">
              {t('sketch.symbolsPanel.emptyHint')}
            </div>
          ) : (
            list.map((symbol) => (
              <div key={symbol.id} className="w-full flex items-center gap-1 px-1 h-8 rounded-md hover:bg-gray-100">
                {editingId === symbol.id ? (
                  <input
                    autoFocus
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onBlur={commitEditing}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitEditing();
                      if (e.key === 'Escape') setEditingId(null);
                    }}
                    className="flex-1 min-w-0 text-xs px-1 py-0.5 border border-gray-300 rounded"
                  />
                ) : (
                  <button
                    className={`flex-1 min-w-0 flex items-center justify-between gap-2 h-full text-left text-xs text-gray-700 ${tw.hoverTextPrimary}`}
                    onClick={() => onPlaceInstance(symbol.id)}
                    title={t('sketch.symbolsPanel.placeInstance', { name: symbol.name })}
                  >
                    <span className="truncate">{symbol.name}</span>
                    <span className="text-[10px] text-gray-400 shrink-0">rev {symbol.rev}</span>
                  </button>
                )}
                <button
                  className="w-6 h-6 shrink-0 flex items-center justify-center rounded text-gray-400 hover:bg-gray-200 hover:text-gray-700"
                  title={t('common.rename')}
                  onClick={() => startEditing(symbol)}
                >
                  <Pencil size={12} />
                </button>
                <button
                  className="w-6 h-6 shrink-0 flex items-center justify-center rounded text-gray-400 hover:bg-gray-200 hover:text-gray-700"
                  title={t('sketch.symbolsPanel.publishAsIcon')}
                  onClick={() => onPublishIcon(symbol.id)}
                >
                  <Download size={12} />
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
