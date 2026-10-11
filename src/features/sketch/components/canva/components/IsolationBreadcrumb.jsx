import { Home, ChevronRight } from 'lucide-react';
import { useI18n } from '@/features/i18n';

// Phase 9b -- shows where you are while isolated inside a group (or nested
// groups). Doubles as the "nested group/component navigation UI" bullet
// from the Tier 3 backlog list, per the spec. Clicking "Slide" exits
// isolation entirely; clicking a middle entry jumps back to that level.
export default function IsolationBreadcrumb({ sceneGraph, isolationStack, onJumpTo }) {
  const { t } = useI18n();
  // A group's own stored name wins; only the generic fallback is translated
  const nameForNode = (node) => node?.properties?.name || t('sketch.nodeNames.group');
  if (!isolationStack.length) return null;

  return (
    <div className="fixed top-16 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 bg-white/90 backdrop-blur-md border border-gray-200/60 rounded-full shadow-sm px-2 py-1 text-xs text-gray-600 select-none">
      <button
        className="flex items-center gap-1 px-1.5 py-0.5 rounded-full hover:bg-gray-100 hover:text-gray-900"
        onClick={() => onJumpTo(-1)}
      >
        <Home size={11} /> {t('sketch.isolation.slide')}
      </button>
      {isolationStack.map((id, i) => {
        const node = sceneGraph?.nodes?.[id];
        const isLast = i === isolationStack.length - 1;
        return (
          <span key={id} className="flex items-center gap-1">
            <ChevronRight size={11} className="text-gray-300" />
            <button
              className={`px-1.5 py-0.5 rounded-full hover:bg-gray-100 ${isLast ? 'text-gray-900 font-medium' : 'hover:text-gray-900'}`}
              onClick={() => onJumpTo(i)}
            >
              {nameForNode(node)}
            </button>
          </span>
        );
      })}
    </div>
  );
}
