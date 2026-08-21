import { Square, Circle, Type, Minus, ImageIcon, Lock, LockOpen, FlipHorizontal, FlipVertical, Copy, Trash2, RotateCw, X, ArrowUpToLine, ArrowUp, ArrowDown, ArrowDownToLine, Hexagon, Star, Pin, Eye } from "lucide-react";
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
    const base = "flex items-center justify-center text-[#475569]";
    switch (type) {
        case 'rect': return <Square size={14} className={base} />;
        case 'circle':
        case 'ellipse': return <Circle size={14} className={base} />;
        case 'text':
        case 'label': return <Type size={14} className={base} />;
        case 'line':
        case 'arrow': return <Minus size={14} className={base} />;
        case 'image': return <ImageIcon size={14} className={base} />;
        default: return <Hexagon size={14} className={base} />;
    }
};

const typeLabel = (type) => {
    const map = {
        rect: 'Rectangle',
        circle: 'Circle',
        ellipse: 'Ellipse',
        text: 'Text',
        label: 'Label',
        line: 'Line',
        arrow: 'Arrow',
        image: 'Image',
    };
    return map[type] || (type ? type.charAt(0).toUpperCase() + type.slice(1) : 'Shape');
};

// Tiny icon button used in header
const IconBtn = ({ onClick, title, active = false, danger = false, children }) => (
    <button
        onClick={onClick}
        title={title}
        style={{
            width: 26, height: 26,
            border: 'none',
            background: active ? '#EFF6FF' : 'transparent',
            borderRadius: 8,
            color: danger ? '#EF4444' : active ? '#2563EB' : '#64748B',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer',
            transition: 'background 0.15s ease, color 0.15s ease',
            flexShrink: 0,
        }}
        onMouseEnter={e => {
            if (!active) {
                e.currentTarget.style.background = danger ? '#FEF2F2' : '#F1F5F9';
                e.currentTarget.style.color = danger ? '#EF4444' : '#0F172A';
            }
        }}
        onMouseLeave={e => {
            e.currentTarget.style.background = active ? '#EFF6FF' : 'transparent';
            e.currentTarget.style.color = danger ? '#EF4444' : active ? '#2563EB' : '#64748B';
        }}
    >
        {children}
    </button>
);

// Pill-style input used in the transform grid
const PillInput = ({ label, value, onChange, onBlur, onKeyDown, type = "number", focused, onFocus }) => (
    <div
        style={{
            height: 30,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '0 9px',
            background: '#FFFFFF',
            border: `1px solid ${focused ? '#2563EB' : '#E2E8F0'}`,
            borderRadius: 9,
            boxShadow: focused ? '0 0 0 3px rgba(37,99,235,.14)' : 'none',
            transition: 'border-color 0.15s, box-shadow 0.15s',
        }}
    >
        <span style={{ fontSize: 11, color: '#94A3B8', fontWeight: 560, flexShrink: 0, userSelect: 'none' }}>
            {label}
        </span>
        <input
            type={type}
            value={value}
            onChange={onChange}
            onBlur={onBlur}
            onKeyDown={onKeyDown}
            onFocus={onFocus}
            style={{
                flex: 1,
                border: 'none',
                outline: 'none',
                background: 'transparent',
                fontSize: 12,
                fontVariantNumeric: 'tabular-nums',
                color: '#0F172A',
                minWidth: 0,
            }}
        />
    </div>
);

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
    onRename,
}) => {
    const isTextType = ["text", "label"].includes(element?.type);
    const effectiveHideSize = hideSize || isTextType;

    const [aspectLocked, setAspectLocked] = useState(false);
    const [focusedField, setFocusedField] = useState(null);
    const [editingName, setEditingName] = useState(false);
    const [nameDraft, setNameDraft] = useState("");
    const size = getDisplaySize(element);

    const startEditingName = () => { setNameDraft(element.name || ""); setEditingName(true); };
    const commitEditingName = () => {
        setEditingName(false);
        const trimmed = nameDraft.trim();
        if (trimmed && trimmed !== element.name) onRename(trimmed);
    };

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
        return { value: localValue === "" ? "" : localValue, onChange, onBlur: handleBlur, onKeyDown: handleKeyDown };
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

    const { isFavorite, addFavorite, removeFavorite } = useFavorites();
    const activeFav = isFavorite(element);

    const toggleFavorite = () => {
        if (activeFav) {
            const currentFavs = JSON.parse(localStorage.getItem('sci-sketch-favorites') || '[]');
            const idx = currentFavs.findIndex(f =>
                f.config.type === element.type &&
                f.config.fill === element.fill &&
                f.config.stroke === element.stroke
            );
            if (idx >= 0) removeFavorite(currentFavs[idx].id);
        } else {
            addFavorite(element);
        }
    };

    const layerLabel = element.zIndex != null ? `Layer ${element.zIndex}` : typeLabel(element.type);

    return (
        <div style={{
            background: '#FFFFFF',
            borderBottom: '1px solid #F1F5F9',
            userSelect: 'none',
        }}>
            {/* ── Row 1: Icon badge + name/type + action buttons ── */}
            <div style={{
                padding: '14px 16px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    {/* Icon badge */}
                    <div style={{
                        width: 26, height: 26,
                        borderRadius: 8,
                        background: '#F1F5F9',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        flexShrink: 0,
                    }}>
                        <ElementIcon type={element.type} />
                    </div>
                    {/* Name + sub-label */}
                    <div>
                        {editingName ? (
                            <input
                                autoFocus
                                value={nameDraft}
                                onChange={(e) => setNameDraft(e.target.value)}
                                onBlur={commitEditingName}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitEditingName();
                                    if (e.key === 'Escape') setEditingName(false);
                                }}
                                style={{
                                    fontSize: 12.5, fontWeight: 600, color: '#0F172A', lineHeight: 1.2,
                                    border: '1px solid #E2E8F0', borderRadius: 5, padding: '1px 4px',
                                    outline: 'none', minWidth: 0, maxWidth: 140,
                                }}
                            />
                        ) : (
                            <div
                                style={{ fontSize: 12.5, fontWeight: 600, color: '#0F172A', lineHeight: 1.2, cursor: onRename ? 'text' : 'default' }}
                                onDoubleClick={onRename ? startEditingName : undefined}
                                title={onRename ? 'Double-click to rename' : undefined}
                            >
                                {element.name || typeLabel(element.type)}
                            </div>
                        )}
                        <div style={{ fontSize: 11, color: '#64748B', lineHeight: 1.3 }}>
                            {typeLabel(element.type)} · {layerLabel}
                        </div>
                    </div>
                </div>

                {/* Action buttons */}
                <div style={{ display: 'flex', gap: 2 }}>
                    <IconBtn onClick={toggleFavorite} title={activeFav ? "Remove from Favorites" : "Add to Favorites"} active={activeFav}>
                        <Star size={14} fill={activeFav ? "currentColor" : "none"} />
                    </IconBtn>
                    {onReset && (
                        <IconBtn onClick={onReset} title="Reset all styles">
                            <RotateCw size={13} />
                        </IconBtn>
                    )}
                    <IconBtn
                        onClick={() => onTogglePin?.()}
                        title={isPinned ? "Unpin editor" : "Pin editor"}
                        active={isPinned}
                    >
                        <Pin size={13} />
                    </IconBtn>
                    <IconBtn onClick={() => onClose?.()} title="Close">
                        <X size={14} />
                    </IconBtn>
                </div>
            </div>

            {/* ── Row 2: Transform grid ── */}
            <div style={{ padding: '0 8px 8px' }}>
                <div style={{
                    borderRadius: 12,
                    background: '#F8FAFC',
                    border: '1px solid #F1F5F9',
                    padding: '2px 10px 10px',
                }}>
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: effectiveHideSize ? '1fr 1fr 1fr' : '1fr 1fr 1fr 1fr 1fr',
                        gap: 6,
                        marginTop: 8,
                    }}>
                        <PillInput
                            label="X"
                            {...xProps}
                            focused={focusedField === 'x'}
                            onFocus={() => setFocusedField('x')}
                            onBlur={(e) => { setFocusedField(null); xProps.onBlur(e); }}
                        />
                        <PillInput
                            label="Y"
                            {...yProps}
                            focused={focusedField === 'y'}
                            onFocus={() => setFocusedField('y')}
                            onBlur={(e) => { setFocusedField(null); yProps.onBlur(e); }}
                        />
                        {!effectiveHideSize && (
                            <>
                                <PillInput
                                    label="W"
                                    {...wProps}
                                    focused={focusedField === 'w'}
                                    onFocus={() => setFocusedField('w')}
                                    onBlur={(e) => { setFocusedField(null); wProps.onBlur(e); }}
                                />
                                <PillInput
                                    label="H"
                                    {...hProps}
                                    focused={focusedField === 'h'}
                                    onFocus={() => setFocusedField('h')}
                                    onBlur={(e) => { setFocusedField(null); hProps.onBlur(e); }}
                                />
                            </>
                        )}
                        {/* Rotation input */}
                        <PillInput
                            label="°"
                            {...rotProps}
                            focused={focusedField === 'rot'}
                            onFocus={() => setFocusedField('rot')}
                            onBlur={(e) => { setFocusedField(null); rotProps.onBlur(e); }}
                        />
                    </div>

                    {/* Flip / aspect toggle row */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 6 }}>
                        {/* Flip segment */}
                        <div style={{
                            height: 30,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 2,
                            padding: 2,
                            background: '#F1F5F9',
                            borderRadius: 9,
                        }}>
                            <button
                                onClick={() => onFlip ? onFlip('horizontal') : updateTransform(element.id, { scaleX: -(element.scaleX ?? 1) })}
                                title="Flip Horizontal"
                                style={{
                                    flex: 1, height: 26, border: 'none',
                                    background: '#FFFFFF', borderRadius: 7,
                                    color: '#0F172A', display: 'flex',
                                    alignItems: 'center', justifyContent: 'center',
                                    cursor: 'pointer',
                                    boxShadow: '0 1px 3px rgba(15,23,42,.08)',
                                }}
                            >
                                <FlipHorizontal size={13} />
                            </button>
                            <button
                                onClick={() => onFlip ? onFlip('vertical') : updateTransform(element.id, { scaleY: -(element.scaleY ?? 1) })}
                                title="Flip Vertical"
                                style={{
                                    flex: 1, height: 26, border: 'none',
                                    background: 'transparent', borderRadius: 7,
                                    color: '#64748B', display: 'flex',
                                    alignItems: 'center', justifyContent: 'center',
                                    cursor: 'pointer',
                                    transition: 'background 0.15s ease',
                                }}
                                onMouseEnter={e => { e.currentTarget.style.background = '#FFFFFF'; e.currentTarget.style.color = '#0F172A'; }}
                                onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#64748B'; }}
                            >
                                <FlipVertical size={13} />
                            </button>
                        </div>

                        {/* Arrange / utility */}
                        <div style={{
                            height: 30,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 2,
                            padding: 2,
                            background: '#F1F5F9',
                            borderRadius: 9,
                        }}>
                            {[
                                { icon: <ArrowUpToLine size={11} />, action: () => onArrange?.(element.id, 'front'), title: 'Bring to Front' },
                                { icon: <ArrowUp size={11} />, action: () => onArrange?.(element.id, 'forward'), title: 'Bring Forward' },
                                { icon: <ArrowDown size={11} />, action: () => onArrange?.(element.id, 'backward'), title: 'Send Backward' },
                                { icon: <ArrowDownToLine size={11} />, action: () => onArrange?.(element.id, 'back'), title: 'Send to Back' },
                            ].map((btn, i) => (
                                <button
                                    key={i}
                                    onClick={btn.action}
                                    title={btn.title}
                                    style={{
                                        flex: 1, height: 26, border: 'none',
                                        background: 'transparent', borderRadius: 7,
                                        color: '#64748B', display: 'flex',
                                        alignItems: 'center', justifyContent: 'center',
                                        cursor: 'pointer',
                                        transition: 'background 0.15s ease',
                                    }}
                                    onMouseEnter={e => { e.currentTarget.style.background = '#FFFFFF'; e.currentTarget.style.color = '#0F172A'; }}
                                    onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#64748B'; }}
                                >
                                    {btn.icon}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Lock + Duplicate + Delete row */}
                    <div style={{ display: 'flex', gap: 6, marginTop: 6, alignItems: 'center' }}>
                        <button
                            onClick={() => updateProperties(element.id, { locked: !element.locked })}
                            title={element.locked ? 'Unlock' : 'Lock'}
                            style={{
                                height: 30, flex: 1,
                                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
                                border: `1px solid ${element.locked ? '#BFDBFE' : '#E2E8F0'}`,
                                borderRadius: 9,
                                background: element.locked ? '#EFF6FF' : '#FFFFFF',
                                color: element.locked ? '#2563EB' : '#64748B',
                                fontSize: 11, fontWeight: 560,
                                cursor: 'pointer',
                                transition: 'all 0.15s ease',
                            }}
                        >
                            {element.locked ? <Lock size={11} /> : <LockOpen size={11} />}
                            <span>{element.locked ? 'Locked' : 'Lock'}</span>
                        </button>
                        <button
                            onClick={() => onDuplicate?.(element.id)}
                            title="Duplicate"
                            style={{
                                height: 30, flex: 1,
                                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
                                border: '1px solid #E2E8F0',
                                borderRadius: 9,
                                background: '#FFFFFF',
                                color: '#64748B',
                                fontSize: 11, fontWeight: 560,
                                cursor: 'pointer',
                                transition: 'all 0.15s ease',
                            }}
                            onMouseEnter={e => { e.currentTarget.style.background = '#F1F5F9'; }}
                            onMouseLeave={e => { e.currentTarget.style.background = '#FFFFFF'; }}
                        >
                            <Copy size={11} />
                            <span>Duplicate</span>
                        </button>
                        <button
                            onClick={() => onDelete?.(element.id)}
                            title="Delete"
                            style={{
                                height: 30, flex: 1,
                                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
                                border: '1px solid #FECACA',
                                borderRadius: 9,
                                background: '#FFFFFF',
                                color: '#EF4444',
                                fontSize: 11, fontWeight: 560,
                                cursor: 'pointer',
                                transition: 'all 0.15s ease',
                            }}
                            onMouseEnter={e => { e.currentTarget.style.background = '#FEF2F2'; }}
                            onMouseLeave={e => { e.currentTarget.style.background = '#FFFFFF'; }}
                        >
                            <Trash2 size={11} />
                            <span>Delete</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SharedHeader;
