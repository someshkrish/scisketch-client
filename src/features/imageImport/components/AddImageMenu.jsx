import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BarChart3, Presentation, Upload } from 'lucide-react';
import { useI18n } from '@/features/i18n';

const MENU_WIDTH = 270;
const EDGE = 8;

/**
 * The three-way "Add image" menu of an empty poster image frame: From illustration, From graph, Upload
 * from device. Opens at the click position and is moved back inside the window when it would overflow.
 * Escape or a click outside closes it. `onSelect('illustration' | 'graph' | 'device')`.
 * `disabledIds` greys out options that cannot be used (e.g. the two server-backed sources for a
 * signed-out draft); `disabledHint` is their tooltip.
 */
export default function AddImageMenu({ anchor, onSelect, onClose, disabledIds = [], disabledHint }) {
    const { t } = useI18n();
    const ref = useRef(null);
    const [pos, setPos] = useState({ left: anchor.x, top: anchor.y });

    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        const { width, height } = el.getBoundingClientRect();
        setPos({
            left: Math.max(EDGE, Math.min(anchor.x - width / 2, window.innerWidth - width - EDGE)),
            top: Math.max(EDGE, Math.min(anchor.y + 8, window.innerHeight - height - EDGE)),
        });
    }, [anchor.x, anchor.y]);

    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
        window.addEventListener('keydown', onKey);
        window.addEventListener('mousedown', onDown, true);
        return () => {
            window.removeEventListener('keydown', onKey);
            window.removeEventListener('mousedown', onDown, true);
        };
    }, [onClose]);

    const items = [
        { id: 'illustration', icon: Presentation, title: t('imageImport.menu.illustration'), hint: t('imageImport.menu.illustrationHint') },
        { id: 'graph', icon: BarChart3, title: t('imageImport.menu.graph'), hint: t('imageImport.menu.graphHint') },
        { id: 'device', icon: Upload, title: t('imageImport.menu.device'), hint: t('imageImport.menu.deviceHint') },
    ];

    return createPortal(
        <div
            ref={ref}
            role="menu"
            className="fixed rounded-xl border border-[#D1D5D0] bg-white p-1.5 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.3)]"
            style={{ left: pos.left, top: pos.top, width: MENU_WIDTH, zIndex: 10040 }}
        >
            {items.map((item) => (
                <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    disabled={disabledIds.includes(item.id)}
                    title={disabledIds.includes(item.id) ? disabledHint : undefined}
                    onClick={() => onSelect(item.id)}
                    className="flex w-full items-center gap-3 rounded-lg p-2.5 text-left transition-colors enabled:hover:bg-[#E8F5E9] disabled:cursor-not-allowed disabled:opacity-45"
                >
                    <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg bg-[#E8F5E9] text-[#2D4A3E]"><item.icon size={17} /></span>
                    <span className="min-w-0">
                        <span className="block text-[13.5px] font-semibold text-gray-800">{item.title}</span>
                        <span className="block text-xs text-gray-500">{item.hint}</span>
                    </span>
                </button>
            ))}
        </div>,
        document.body,
    );
}
