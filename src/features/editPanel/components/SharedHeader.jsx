import { Square, Circle, Type, Minus, ImageIcon, Lock, LockOpen, FlipHorizontal, FlipVertical, Copy, Trash2, RotateCw, X, ArrowUpToLine, ArrowUp, ArrowDown, ArrowDownToLine, Hexagon, Star, Pin } from "lucide-react";
import { useState, useEffect } from "react";
import { useFavorites } from "@/utils/useFavorites";

function getDisplaySize(element) {
    if (element.radius !== undefined) {
        return {
            w: element.radius * 2 * (element.scaleX ?? 1),
            h: element.radius * 2 * (element.scaleY ?? 1)
        };
    }
    if (element.radiusX !== undefined) {
        return {
            w: element.radiusX * 2 * (element.scaleX ?? 1),
            h: element.radiusY * 2 * (element.scaleY ?? 1)
        };
    }
    return {
        w: (element.width ?? 0) * (element.scaleX ?? 1),
        h: (element.height ?? 0) * (element.scaleY ?? 1)
    };
}

function applySize(element, newW, newH, updateTransform, updateProperties) {
    if (element.radius !== undefined) {
        updateTransform(element.id, {
            scaleX: newW / (element.radius * 2),
            scaleY: newH / (element.radius * 2)
        });
    } else if (element.radiusX !== undefined) {
        updateTransform(element.id, {
            scaleX: newW / (element.radiusX * 2),
            scaleY: newH / (element.radiusY * 2)
        });
    } else if (["text", "label"].includes(element.type)) {
        // text: DO NOT write width/height unless explicitly set
    } else {
        updateProperties(element.id, { width: newW, height: newH });
    }
}

const ElementIcon = ({ type }) => {
    switch (type) {
        case 'rect': return <Square size={16} className="text-gray-500" />;
        case 'circle':
        case 'ellipse': return <Circle size={16} className="text-gray-500" />;
        case 'text':
        case 'label': return <Type size={16} className="text-gray-500" />;
        case 'line':
        case 'arrow': return <Minus size={16} className="text-gray-500" />;
        case 'image': return <ImageIcon size={16} className="text-gray-500" />;
        default: return <Hexagon size={16} className="text-gray-500" />;
    }
};

const SharedHeader = ({
    element,
    updateTransform,
    updateProperties,
    onArrange,
    onDelete,
    onDuplicate,
    onClose,
    onReset,
    onFlip,
    hideSize = false,
    isPinned = false,
    onTogglePin,
}) => {
    // Auto-hide size for text elements (they auto-size based on content)
    const isTextType = ["text", "label"].includes(element?.type);
    const effectiveHideSize = hideSize || isTextType;

    const [aspectLocked, setAspectLocked] = useState(false);
    const size = getDisplaySize(element);

    function useLocalInput(externalValue, onChangeCallback) {
        const [localValue, setLocalValue] = useState(externalValue);
        useEffect(() => { setLocalValue(externalValue); }, [externalValue]);
        const handleBlur = () => {
            let parsed = parseFloat(localValue);
            if (isNaN(parsed)) parsed = 0;
            setLocalValue(parsed);
            onChangeCallback(parsed);
        };
        const handleKeyDown = (e) => { if (e.key === 'Enter') e.currentTarget.blur(); };
        const onChange = (e) => setLocalValue(e.target.value);
        return {
            value: localValue === "" ? "" : localValue,
            onChange,
            onBlur: handleBlur,
            onKeyDown: handleKeyDown
        };
    }

    const xProps = useLocalInput(Math.round(element.x ?? 0), val => updateTransform(element.id, { x: val }));
    const yProps = useLocalInput(Math.round(element.y ?? 0), val => updateTransform(element.id, { y: val }));
    const rotProps = useLocalInput(Math.round(element.rotation ?? 0), val => updateTransform(element.id, { rotation: val }));

    const wProps = useLocalInput(Math.round(size.w), (newW) => {
        if (aspectLocked && size.w !== 0) {
            applySize(element, newW, size.h * (newW / size.w), updateTransform, updateProperties);
        } else {
            applySize(element, newW, size.h, updateTransform, updateProperties);
        }
    });

    const hProps = useLocalInput(Math.round(size.h), (newH) => {
        if (aspectLocked && size.h !== 0) {
            applySize(element, size.w * (newH / size.h), newH, updateTransform, updateProperties);
        } else {
            applySize(element, size.w, newH, updateTransform, updateProperties);
        }
    });

    // Connect to global favorites system
    const { isFavorite, addFavorite, removeFavorite } = useFavorites();
    const activeFav = isFavorite(element);

    const toggleFavorite = () => {
        if (activeFav) {
            // Find the favorite ID to remove.
            // (isFavorite only returns a boolean, so we just remove by searching internally if needed,
            // or we add a getFavoriteId function. Since the use case is mostly "Add to favorite", 
            // if we need to remove, we can just find it:
            const currentFavs = JSON.parse(localStorage.getItem('sci-sketch-favorites') || '[]');
            const idx = currentFavs.findIndex(f =>
                f.config.type === element.type &&
                f.config.fill === element.fill &&
                f.config.stroke === element.stroke
            );
            if (idx >= 0) {
                removeFavorite(currentFavs[idx].id);
            }
        } else {
            addFavorite(element);
        }
    };

    // Removed handleWChange and handleHChange because they are baked into wProps/hProps

    return (
        <div className="flex flex-col bg-white border-b border-gray-200 pb-3 mb-0 select-none px-4 pt-3 space-y-3">
            {/* Row 1: Icon + Name */}
            <div className="flex items-center gap-2">
                <ElementIcon type={element.type} />
                <span className="text-sm font-semibold text-gray-700 truncate capitalize flex-1">
                    {element.name || element.type}
                </span>
                <div className="flex items-center gap-1">
                    <button
                        onClick={toggleFavorite}
                        className={`p-1.5 rounded-lg transition ${activeFav ? 'text-yellow-500 hover:bg-yellow-50' : 'text-gray-400 hover:text-yellow-500 hover:bg-yellow-50'}`}
                        title={activeFav ? "Remove from Favorites" : "Add to Favorites"}
                    >
                        <Star size={16} fill={activeFav ? "currentColor" : "none"} className={activeFav ? "text-yellow-400" : ""} />
                    </button>
                    {onReset && (
                        <button onClick={onReset} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition" title="Reset all styles">
                            <RotateCw size={14} />
                        </button>
                    )}
                    <button
                        onClick={() => onTogglePin?.()}
                        className={`p-1.5 rounded-lg transition ${isPinned ? 'text-blue-600 bg-blue-50' : 'text-gray-400 hover:text-gray-700 hover:bg-gray-100'}`}
                        title={isPinned ? "Unpin editor" : "Pin editor"}
                    >
                        <Pin size={14} />
                    </button>
                    <button onClick={() => onClose?.()} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition" title="Close">
                        <X size={16} />
                    </button>
                </div>
            </div>

            {/* Row 2: Geometry */}
            <div className={`grid ${effectiveHideSize ? 'grid-cols-3' : 'grid-cols-5'} gap-2 items-center`}>
                <div className="flex flex-col gap-0.5 relative">
                    <label className="text-[10px] text-gray-400 uppercase tracking-wide">X</label>
                    <input
                        type="number"
                        {...xProps}
                        className="h-7 text-xs border border-gray-200 rounded px-1.5 focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-transparent no-spinners w-full"
                    />
                </div>
                <div className="flex flex-col gap-0.5 relative">
                    <label className="text-[10px] text-gray-400 uppercase tracking-wide">Y</label>
                    <input
                        type="number"
                        {...yProps}
                        className="h-7 text-xs border border-gray-200 rounded px-1.5 focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-transparent no-spinners w-full"
                    />
                </div>

                {!effectiveHideSize && (
                    <>
                        <div className="flex flex-col gap-0.5 relative">
                            <label className="text-[10px] text-gray-400 uppercase tracking-wide">W</label>
                            <input
                                type="number"
                                {...wProps}
                                className="h-7 text-xs border border-gray-200 rounded px-1.5 focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-transparent no-spinners w-full"
                            />
                        </div>

                        <div className="flex items-end justify-center h-full pb-1">
                            <button
                                onClick={() => setAspectLocked(!aspectLocked)}
                                className={`p-1 rounded flex items-center justify-center transition ${aspectLocked ? 'text-blue-600 bg-blue-50' : 'text-gray-400 hover:bg-gray-100'}`}
                                title="Lock aspect ratio"
                            >
                                {aspectLocked ? <Lock size={12} /> : <LockOpen size={12} />}
                            </button>
                        </div>

                        <div className="flex flex-col gap-0.5 relative">
                            <label className="text-[10px] text-gray-400 uppercase tracking-wide">H</label>
                            <input
                                type="number"
                                {...hProps}
                                className="h-7 text-xs border border-gray-200 rounded px-1.5 focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-transparent no-spinners w-full"
                            />
                        </div>
                    </>
                )}

                <div className="flex flex-col gap-0.5 relative col-span-1">
                    <label className="text-[10px] text-gray-400 uppercase tracking-wide flex justify-between">
                        <span>°</span>
                    </label>
                    <div className="relative">
                        <input
                            type="number"
                            {...rotProps}
                            className="h-7 text-xs border border-gray-200 rounded px-1.5 focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-transparent no-spinners w-full pr-5"
                        />
                        <div
                            className="absolute right-1 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border border-gray-400 flex items-center justify-center pointer-events-none"
                            style={{ transform: `rotate(${element.rotation ?? 0}deg)` }}
                        >
                            <div className="w-[1px] h-1.5 bg-gray-400 -translate-y-0.5" />
                        </div>
                    </div>
                </div>

            </div>

            {/* Row 3: Action Buttons */}
            <div className="flex items-center gap-1 justify-between pt-1">
                <div className="flex items-center gap-1">
                    <button onClick={() => onFlip ? onFlip('horizontal') : updateTransform(element.id, { scaleX: -(element.scaleX ?? 1) })} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition" title="Flip Horizontal"><FlipHorizontal size={14} /></button>
                    <button onClick={() => onFlip ? onFlip('vertical') : updateTransform(element.id, { scaleY: -(element.scaleY ?? 1) })} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition" title="Flip Vertical"><FlipVertical size={14} /></button>
                    <div className="w-px h-4 bg-gray-200 mx-1" />
                    <button onClick={() => updateProperties(element.id, { locked: !element.locked })} className={`p-1.5 rounded-lg transition ${element.locked ? 'bg-blue-50 text-blue-600 border border-blue-200' : 'text-gray-400 hover:text-gray-700 hover:bg-gray-100'}`} title="Lock"><Lock size={14} /></button>
                    <div className="w-px h-4 bg-gray-200 mx-1" />
                    <button onClick={() => onArrange?.(element.id, 'front')} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition" title="Bring to Front"><ArrowUpToLine size={14} /></button>
                    <button onClick={() => onArrange?.(element.id, 'forward')} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition" title="Bring Forward"><ArrowUp size={14} /></button>
                    <button onClick={() => onArrange?.(element.id, 'backward')} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition" title="Send Backward"><ArrowDown size={14} /></button>
                    <button onClick={() => onArrange?.(element.id, 'back')} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition" title="Send to Back"><ArrowDownToLine size={14} /></button>
                </div>
                <div className="flex items-center gap-1 ml-auto">
                    <button onClick={() => onDuplicate?.(element.id)} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition" title="Duplicate"><Copy size={14} /></button>
                    <button onClick={() => onDelete?.(element.id)} className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition" title="Delete"><Trash2 size={14} /></button>
                </div>
            </div>

        </div>
    );
};

export default SharedHeader;
