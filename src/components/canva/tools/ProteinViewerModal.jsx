import React, { useState, useEffect, useRef, useCallback } from "react";
import { X, Camera, RefreshCw, Search, Maximize2, Minimize2 } from "lucide-react";
import { brand, pdb as pdbColors } from "../../../theme/colors";

// ── 3Dmol style & colour mappings ─────────────────────────────────────────────

const STRUCTURE_STYLES = [
    // Representations
    { key: "cartoon",         label: "Cartoon" },
    { key: "ribbon",          label: "Ribbon" },
    { key: "tube",            label: "Tube" },
    { key: "trace",           label: "Trace" },
    { key: "lines",           label: "Lines" },
    { key: "licorice",        label: "Licorice" },
    { key: "ball-stick",      label: "Ball & Stick" },
    { key: "spacefill",       label: "Spacefill" },
    // Surfaces
    // { key: "surface",         label: "Surface" },
    { key: "vdw",             label: "Van Der Waals" },
    { key: "sas",             label: "SAS" },
    { key: "ses",             label: "SES" },
    { key: "quick-surface",   label: "Quick Surface" },
    { key: "contact-surface", label: "Contact Surface" },
];

const COLOR_STYLES = [
    { key: "spectrum",  label: "Spectrum" },
    { key: "chain",     label: "Chain" },
    { key: "element",   label: "Element" },
    { key: "uniform",   label: "Uniform" },
    { key: "b-factor",  label: "B-Factor" },
    { key: "residue",   label: "Residue" },
];

/**
 * 3Dmol colour system:
 *  - `cartoon` uses `color` prop: "spectrum", "chain", hex, etc.
 *  - `stick`, `sphere`, `line` use `colorscheme` prop: named scheme or object
 *  - Surfaces use `colorscheme` in the surface options
 */

/** Colour prop for cartoon-based representations */
const buildCartoonColor = (colorKey) => {
    switch (colorKey) {
        case "spectrum":  return "spectrum";
        case "chain":     return "chain";
        case "element":   return "default";
        case "uniform":   return brand.accent;
        case "b-factor":  return "b";
        case "residue":   return "amino";
        default:          return "spectrum";
    }
};

/** Colorscheme for atom-level representations (stick, sphere, line) */
const buildAtomStyle = (colorKey) => {
    switch (colorKey) {
        case "spectrum":  return { colorscheme: { prop: "resi", gradient: "roygb" } };
        case "chain":     return { colorscheme: "chain" };
        case "element":   return { colorscheme: "Jmol" };
        case "uniform":   return { color: brand.accent };
        case "b-factor":  return { colorscheme: { prop: "b", gradient: "rwb" } };
        case "residue":   return { colorscheme: "amino" };
        default:          return { colorscheme: { prop: "resi", gradient: "roygb" } };
    }
};

/** Surface colorscheme */
const buildSurfaceColor = (colorKey) => {
    switch (colorKey) {
        case "spectrum":  return { colorscheme: { prop: "resi", gradient: "roygb" } };
        case "chain":     return { colorscheme: "chain" };
        case "element":   return { colorscheme: "Jmol" };
        case "uniform":   return { color: brand.accent };
        case "b-factor":  return { colorscheme: { prop: "b", gradient: "rwb" } };
        case "residue":   return { colorscheme: "amino" };
        default:          return { colorscheme: { prop: "resi", gradient: "roygb" } };
    }
};

// Surface type constants (from 3Dmol.SurfaceType)
const ST = { VDW: 1, MS: 2, SAS: 3, SES: 4 };

/** Helper: add a coloured surface with a faint cartoon base */
const addSurfaceWithBase = (viewer, surfaceType, colorKey, surfaceOpts = {}) => {
    const cartoonColor = buildCartoonColor(colorKey);
    viewer.setStyle({}, { cartoon: { color: cartoonColor, opacity: 0.25 } });
    const surfColor = buildSurfaceColor(colorKey);
    viewer.addSurface(surfaceType, { opacity: 0.85, ...surfColor, ...surfaceOpts }, {});
};

/** Apply structure + colour to the viewer */
const applyStyle = (viewer, structKey, colorKey, editOpts = {}) => {
    if (!viewer) return;

    // Remove any existing surfaces before re-applying
    viewer.removeAllSurfaces();

    const { overlayColor: oc, opacity: op } = editOpts;
    const resolvedOpacity = op != null ? op : 1;

    // If an overlay colour is selected, force uniform colouring
    const effectiveColorKey = oc ? "uniform" : colorKey;
    const cc = oc || buildCartoonColor(effectiveColorKey);
    const ac = oc ? { color: oc } : buildAtomStyle(effectiveColorKey);

    switch (structKey) {
        // ── Cartoon-based representations (use `color`) ──
        case "cartoon":
            viewer.setStyle({}, { cartoon: { color: cc, opacity: resolvedOpacity } });
            break;
        case "ribbon":
            viewer.setStyle({}, { cartoon: { color: cc, ribbon: true, arrows: false, opacity: resolvedOpacity } });
            break;
        case "tube":
            viewer.setStyle({}, { cartoon: { color: cc, tubes: true, arrows: false, thickness: 0.8, opacity: resolvedOpacity } });
            break;
        case "trace":
            viewer.setStyle({}, { cartoon: { color: cc, style: "trace", thickness: 0.3, opacity: resolvedOpacity } });
            break;

        // ── Atom-based representations (use `colorscheme`) ──
        case "lines":
            viewer.setStyle({}, { line: { ...ac, opacity: resolvedOpacity } });
            break;
        case "licorice":
            viewer.setStyle({}, { stick: { radius: 0.15, ...ac, opacity: resolvedOpacity } });
            break;
        case "ball-stick":
            viewer.setStyle({}, { stick: { ...ac, opacity: resolvedOpacity }, sphere: { scale: 0.3, ...ac, opacity: resolvedOpacity } });
            break;
        case "spacefill":
            viewer.setStyle({}, { sphere: { ...ac, opacity: resolvedOpacity } });
            break;

        // ── Surfaces (coloured surface shell + faint cartoon base) ──
        case "vdw":
            addSurfaceWithBase(viewer, ST.VDW, effectiveColorKey, { opacity: resolvedOpacity * 0.85 });
            break;
        case "sas":
            addSurfaceWithBase(viewer, ST.SAS, effectiveColorKey, { opacity: resolvedOpacity * 0.85 });
            break;
        case "ses":
            addSurfaceWithBase(viewer, ST.SES, effectiveColorKey, { opacity: resolvedOpacity * 0.85 });
            break;
        case "quick-surface":
            addSurfaceWithBase(viewer, ST.MS, effectiveColorKey, { opacity: resolvedOpacity * 0.85 });
            break;
        case "contact-surface":
            addSurfaceWithBase(viewer, ST.VDW, effectiveColorKey, { opacity: resolvedOpacity * 0.75 });
            break;

        default:
            viewer.setStyle({}, { cartoon: { color: cc, opacity: resolvedOpacity } });
    }
    viewer.render();
};

// ── Component ─────────────────────────────────────────────────────────────────

const ProteinViewerModal = ({ isOpen, onClose, onInsert }) => {
    const [pdbId, setPdbId]                   = useState("1CRN");
    const [isLoading, setIsLoading]           = useState(false);
    const [error, setError]                   = useState(null);
    const [structureInfo, setStructureInfo]    = useState(null);
    const [structureStyle, setStructureStyle]  = useState("cartoon");
    const [colorStyle, setColorStyle]          = useState("spectrum");
    const [isExpanded, setIsExpanded]          = useState(false);

    // ── Edit panel state ──────────────────────────────────────────────────────
    const EDIT_DEFAULTS = { overlayColor: null, transparency: 76, saturation: 100, glow: 0 };
    const [overlayColor, setOverlayColor]     = useState(EDIT_DEFAULTS.overlayColor);
    const [transparency, setTransparency]     = useState(EDIT_DEFAULTS.transparency);
    const [saturation, setSaturation]         = useState(EDIT_DEFAULTS.saturation);
    const [glow, setGlow]                     = useState(EDIT_DEFAULTS.glow);

    const resetEditStyles = () => {
        setOverlayColor(EDIT_DEFAULTS.overlayColor);
        setTransparency(EDIT_DEFAULTS.transparency);
        setSaturation(EDIT_DEFAULTS.saturation);
        setGlow(EDIT_DEFAULTS.glow);
    };

    const viewerWrapperRef   = useRef(null);
    const viewerContainerRef = useRef(null);
    const viewerRef          = useRef(null);
    const initAttemptedRef   = useRef(false);
    const resizeObserverRef  = useRef(null);

    // ── Cleanup on close ──────────────────────────────────────────────────────
    useEffect(() => {
        if (!isOpen) {
            resizeObserverRef.current?.disconnect();
            resizeObserverRef.current = null;
            viewerRef.current = null;
            initAttemptedRef.current = false;
            if (viewerContainerRef.current) {
                viewerContainerRef.current.innerHTML = "";
                viewerContainerRef.current.style.width  = "";
                viewerContainerRef.current.style.height = "";
            }
        }
    }, [isOpen]);

    // ── Init after modal paint ────────────────────────────────────────────────
    useEffect(() => {
        if (!isOpen || initAttemptedRef.current) return;
        initAttemptedRef.current = true;
        requestAnimationFrame(() => requestAnimationFrame(() => initViewer()));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    // ── Re-apply style when user changes structure/color/overlay/transparency ─
    useEffect(() => {
        if (viewerRef.current && structureInfo) {
            applyStyle(viewerRef.current, structureStyle, colorStyle, {
                overlayColor,
                opacity: transparency / 100,
            });
        }
    }, [structureStyle, colorStyle, structureInfo, overlayColor, transparency]);

    // ── Load 3Dmol script once ────────────────────────────────────────────────
    const load3Dmol = useCallback(() => new Promise((resolve, reject) => {
        if (window.$3Dmol) { resolve(window.$3Dmol); return; }
        const s = document.createElement("script");
        s.src = "https://3dmol.csb.pitt.edu/build/3Dmol-min.js";
        s.onload  = () => window.$3Dmol ? resolve(window.$3Dmol) : reject(new Error("3Dmol not on window"));
        s.onerror = () => reject(new Error("Failed to load 3Dmol.js"));
        document.head.appendChild(s);
    }), []);

    // ── Create the viewer ─────────────────────────────────────────────────────
    const initViewer = useCallback(async () => {
        try {
            const $3Dmol = await load3Dmol();

            const wrapper = viewerWrapperRef.current;
            const el      = viewerContainerRef.current;
            if (!wrapper || !el) return;

            el.innerHTML = "";
            const w = wrapper.clientWidth;
            const h = wrapper.clientHeight;

            if (w === 0 || h === 0) {
                setError("Could not determine viewer size. Please try reopening.");
                return;
            }

            el.style.width  = `${w}px`;
            el.style.height = `${h}px`;

            const viewer = $3Dmol.createViewer(el, {
                backgroundColor: "white",
                antialias: true,
                width: w,
                height: h,
            });

            viewer.resize();
            viewerRef.current = viewer;

            const ro = new ResizeObserver((entries) => {
                for (const entry of entries) {
                    const { width, height } = entry.contentRect;
                    if (width > 0 && height > 0 && viewerRef.current) {
                        el.style.width  = `${width}px`;
                        el.style.height = `${height}px`;
                        viewerRef.current.resize();
                        viewerRef.current.render();
                    }
                }
            });
            ro.observe(wrapper);
            resizeObserverRef.current = ro;

            loadPdb(pdbId, viewer);
        } catch (e) {
            console.error("[3Dmol] Init failed:", e);
            setError("Failed to initialize 3D viewer. Please refresh and try again.");
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pdbId]);

    // ── Fetch & render a PDB ──────────────────────────────────────────────────
    const loadPdb = useCallback(async (id, viewerInstance) => {
        const viewer = viewerInstance || viewerRef.current;
        if (!viewer || !id) return;

        setIsLoading(true);
        setError(null);
        setStructureInfo(null);

        try {
            const url = `https://files.rcsb.org/download/${id.toUpperCase()}.pdb`;
            const res = await fetch(url);
            if (!res.ok) throw new Error("not_found");

            const pdbData = await res.text();

            viewer.removeAllModels();
            viewer.addModel(pdbData, "pdb");

            // Apply current style selections
            applyStyle(viewer, structureStyle, colorStyle);
            viewer.zoomTo();
            viewer.render();

            const atoms  = viewer.getModel(0).selectedAtoms({});
            const chains = new Set(atoms.map(a => a.chain).filter(Boolean));

            setStructureInfo({
                id:         id.toUpperCase(),
                atomCount:  atoms.length,
                chainCount: chains.size,
                chains:     [...chains].join(", ") || "—",
            });
        } catch (e) {
            console.error("[3Dmol] load error:", e);
            setError("Please ensure the Protein ID is valid and try again.");
        } finally {
            setIsLoading(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [structureStyle, colorStyle]);

    const handleSearch = (e) => {
        e.preventDefault();
        const t = pdbId.trim();
        if (t) loadPdb(t);
    };

    const handleSnapshot = useCallback(() => {
        if (!viewerRef.current) return;
        try {
            const dataUrl = viewerRef.current.pngURI();
            if (!dataUrl) throw new Error("Could not capture snapshot");
            const img = new Image();
            img.onload = () => onInsert({
                id:       `protein-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                type:     "image",
                url:      dataUrl,
                x:        100 + Math.random() * 50,
                y:        100 + Math.random() * 50,
                width:    Math.min(img.width,  400),
                height:   Math.min(img.height, 400),
                rotation: 0,
                isPdb:    true,
                pdbId:    pdbId.toUpperCase(),
            });
            img.src = dataUrl;
        } catch (e) {
            setError("Failed to capture snapshot. Please try again.");
        }
    }, [pdbId, onInsert]);

    // ── Toggle fullscreen ──────────────────────────────────────────────────────
    const toggleExpand = useCallback(() => {
        setIsExpanded(prev => !prev);
        // Give the CSS transition time to settle, then resize the viewer
        setTimeout(() => {
            if (viewerRef.current) {
                viewerRef.current.resize();
                viewerRef.current.render();
            }
        }, 320);
    }, []);

    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm"
            onClick={(e) => e.target === e.currentTarget && onClose()}
        >
            <div
                className={`bg-white shadow-2xl flex flex-col overflow-hidden ${
                    isExpanded
                        ? "w-screen max-w-none rounded-none"
                        : "w-[95vw] max-w-5xl rounded-2xl"
                }`}
                style={{
                    height: isExpanded ? "100vh" : "85vh",
                    transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
                }}
                onClick={(e) => e.stopPropagation()}
            >
                {/* ── Header ── */}
                <div
                    className="px-6 py-4 flex items-center justify-between shrink-0"
                    style={{ borderBottom: `1px solid ${brand.border}` }}
                >
                    <div className="flex items-center gap-4">
                        <h2 className="text-xl font-bold" style={{ color: brand.primary }}>
                            PDB Builder
                        </h2>

                        <form onSubmit={handleSearch} className="flex items-center">
                            <div className="relative flex items-center">
                                <Search className="absolute left-3 text-gray-400" size={16} />
                                <input
                                    type="text"
                                    value={pdbId}
                                    onChange={(e) => setPdbId(e.target.value.toUpperCase())}
                                    placeholder="Enter PDB ID (e.g. 1CRN)"
                                    className="pl-9 pr-3 py-1.5 border rounded-l-lg text-sm focus:outline-none w-48 uppercase"
                                    style={{
                                        borderColor: brand.border,
                                        "--tw-ring-color": pdbColors.focusRing,
                                    }}
                                    maxLength={6}
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={isLoading}
                                className="px-3 py-1.5 border-y border-r rounded-r-lg disabled:opacity-50 transition-colors text-sm font-medium"
                                style={{
                                    borderColor: brand.border,
                                    background: pdbColors.activeOptionBg,
                                    color: pdbColors.activeOption,
                                }}
                            >
                                {isLoading ? <RefreshCw size={16} className="animate-spin" /> : "Load"}
                            </button>
                        </form>

                        {structureInfo && (
                            <div className="text-xs text-gray-500 flex gap-3">
                                <span className="font-semibold" style={{ color: brand.primary }}>
                                    {structureInfo.id}
                                </span>
                                <span>{structureInfo.atomCount.toLocaleString()} atoms</span>
                                <span>{structureInfo.chainCount} chain(s): {structureInfo.chains}</span>
                            </div>
                        )}
                    </div>

                    <div className="flex items-center gap-1">
                        <button
                            onClick={toggleExpand}
                            className="p-2 hover:bg-gray-100 rounded-full transition-colors text-gray-500"
                            title={isExpanded ? "Shrink" : "Expand"}
                        >
                            {isExpanded ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                        </button>
                        <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition-colors text-gray-500">
                            <X size={20} />
                        </button>
                    </div>
                </div>

                {/* ── Body ── */}
                <div className="flex overflow-hidden" style={{ flex: "1 1 0", minHeight: 0 }}>

                    {/* Sidebar — Style Controls */}
                    <div
                        className="w-[280px] flex flex-col shrink-0 overflow-y-auto"
                        style={{ borderRight: `1px solid ${brand.border}` }}
                    >
                        <StyleSection title="Representations">
                            <div className="grid grid-cols-3 gap-1.5">
                                {STRUCTURE_STYLES.filter(s => !["vdw","sas","ses","quick-surface","contact-surface"].includes(s.key)).map(s => (
                                    <StyleOption
                                        key={s.key}
                                        styleKey={s.key}
                                        title={s.label}
                                        active={structureStyle === s.key}
                                        onClick={() => setStructureStyle(s.key)}
                                    />
                                ))}
                            </div>
                        </StyleSection>

                        <StyleSection title="Surfaces">
                            <div className="grid grid-cols-3 gap-1.5">
                                {STRUCTURE_STYLES.filter(s => ["vdw","sas","ses","quick-surface","contact-surface"].includes(s.key)).map(s => (
                                    <StyleOption
                                        key={s.key}
                                        styleKey={s.key}
                                        title={s.label}
                                        active={structureStyle === s.key}
                                        onClick={() => setStructureStyle(s.key)}
                                    />
                                ))}
                            </div>
                        </StyleSection>

                        <StyleSection title="Color Style">
                            <div className="grid grid-cols-3 gap-1.5">
                                {COLOR_STYLES.map(c => (
                                    <ColorOption
                                        key={c.key}
                                        colorKey={c.key}
                                        title={c.label}
                                        active={colorStyle === c.key}
                                        onClick={() => setColorStyle(c.key)}
                                    />
                                ))}
                            </div>
                        </StyleSection>

                        <div
                            className="p-3 m-3 rounded-lg text-xs"
                            style={{
                                background: pdbColors.infoBg,
                                border: `1px solid ${brand.border}`,
                                color: pdbColors.infoText,
                            }}
                        >
                            <strong>Tip:</strong> Use mouse to rotate, scroll to zoom,
                            right-click to pan the 3D structure.
                        </div>
                    </div>

                    {/* Viewer area */}
                    <div
                        ref={viewerWrapperRef}
                        className="flex-1 bg-gray-100 min-w-0 overflow-hidden"
                        style={{
                            position: "relative",
                            filter: `saturate(${saturation / 100}) drop-shadow(0 0 ${glow * 0.4}px ${overlayColor || pdbColors.sliderFill})`,
                            transition: "filter 0.25s ease",
                        }}
                    >
                        <div
                            ref={viewerContainerRef}
                            style={{ display: "block", overflow: "hidden" }}
                        />

                        {isLoading && (
                            <div className="absolute inset-0 flex items-center justify-center bg-white/70 backdrop-blur-sm z-10">
                                <div className="bg-white p-4 rounded-xl shadow-lg flex items-center gap-3">
                                    <RefreshCw
                                        className="animate-spin"
                                        size={24}
                                        style={{ color: pdbColors.spinnerColor }}
                                    />
                                    <span className="font-medium text-gray-700">
                                        Loading {pdbId.toUpperCase()}…
                                    </span>
                                </div>
                            </div>
                        )}

                        {error && !isLoading && (
                            <div className="absolute inset-0 flex items-center justify-center bg-white/70 z-10">
                                <div className="bg-red-50 border border-red-200 p-6 rounded-xl max-w-md text-center">
                                    <p className="text-red-700 font-medium mb-2">Error</p>
                                    <p className="text-red-600 text-sm">{error}</p>
                                    <button
                                        onClick={() => { setError(null); loadPdb(pdbId); }}
                                        className="mt-3 px-4 py-1.5 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg text-sm transition-colors"
                                    >
                                        Retry
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* ── Right Edit Panel ── */}
                    <div
                        className="w-[260px] flex flex-col shrink-0 overflow-y-auto"
                        style={{ borderLeft: `1px solid ${pdbColors.editPanelBorder}` }}
                    >
                        {/* Panel header */}
                        <div className="px-4 pt-4 pb-2 flex items-center justify-between">
                            <h3 className="text-sm font-bold" style={{ color: brand.primary }}>Style</h3>
                            <button
                                onClick={resetEditStyles}
                                className="text-xs font-semibold cursor-pointer hover:underline transition-colors"
                                style={{ color: pdbColors.resetText }}
                            >
                                Reset styles
                            </button>
                        </div>

                        {/* Color Overlay */}
                        <div className="px-4 py-3" style={{ borderBottom: `1px solid ${brand.border}` }}>
                            <div className="flex items-center gap-1.5 mb-2.5">
                                <span className="text-xs font-semibold" style={{ color: "#374151" }}>Color Overlay</span>
                                <CrownBadge />
                            </div>
                            <ColorSwatchRow
                                activeColor={overlayColor}
                                onSelect={(c) => setOverlayColor(c === overlayColor ? null : c)}
                            />
                        </div>

                        {/* Transparency */}
                        <div className="px-4 py-3" style={{ borderBottom: `1px solid ${brand.border}` }}>
                            <EditPanelSlider
                                label="Transparency"
                                value={transparency}
                                onChange={setTransparency}
                                min={0}
                                max={100}
                            />
                        </div>

                        {/* Saturation */}
                        <div className="px-4 py-3" style={{ borderBottom: `1px solid ${brand.border}` }}>
                            <EditPanelSlider
                                label="Saturation"
                                value={saturation}
                                onChange={setSaturation}
                                min={0}
                                max={100}
                                badge
                            />
                        </div>

                        {/* Glow */}
                        <div className="px-4 py-3" style={{ borderBottom: `1px solid ${brand.border}` }}>
                            <EditPanelSlider
                                label="Glow"
                                value={glow}
                                onChange={setGlow}
                                min={0}
                                max={100}
                                badge
                            />
                        </div>
                    </div>
                </div>

                {/* ── Footer ── */}
                <div
                    className="px-6 py-4 flex justify-between items-center shrink-0"
                    style={{ borderTop: `1px solid ${brand.border}` }}
                >
                    <div className="text-sm text-gray-500">
                        Please remember to cite your protein structure properly.
                    </div>
                    <button
                        onClick={handleSnapshot}
                        disabled={isLoading || !structureInfo}
                        className="disabled:opacity-50 disabled:cursor-not-allowed text-white px-6 py-2.5 rounded-lg font-medium shadow-sm transition-all flex items-center gap-2"
                        style={{ background: pdbColors.btnBg }}
                        onMouseEnter={e => e.currentTarget.style.background = pdbColors.btnHover}
                        onMouseLeave={e => e.currentTarget.style.background = pdbColors.btnBg}
                    >
                        <Camera size={18} />
                        Save as new icon
                    </button>
                </div>
            </div>
        </div>
    );
};

// ── Mini-icon SVGs for each structure style ───────────────────────────────────

const STYLE_ICONS = {
    cartoon:  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M6 22C8 14 12 10 16 16C20 22 24 18 26 10" stroke={c} strokeWidth="3" strokeLinecap="round" fill="none"/>
        </svg>
    ),
    ribbon:  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M6 24C10 16 14 10 16 16C18 22 22 16 26 8" stroke={c} strokeWidth="4" strokeLinecap="round" opacity="0.7" fill="none"/>
            <path d="M6 24C10 16 14 10 16 16C18 22 22 16 26 8" stroke={c} strokeWidth="1.5" strokeLinecap="round" fill="none"/>
        </svg>
    ),
    tube:  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M6 22C10 14 14 10 16 16C18 22 22 18 26 10" stroke={c} strokeWidth="5" strokeLinecap="round" opacity="0.5" fill="none"/>
            <path d="M6 22C10 14 14 10 16 16C18 22 22 18 26 10" stroke={c} strokeWidth="2" strokeLinecap="round" fill="none"/>
        </svg>
    ),
    trace:  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M6 22C10 14 14 10 16 16C18 22 22 18 26 10" stroke={c} strokeWidth="1.5" strokeLinecap="round" strokeDasharray="2 2" fill="none"/>
            <circle cx="8" cy="19" r="1.5" fill={c}/>
            <circle cx="16" cy="16" r="1.5" fill={c}/>
            <circle cx="24" cy="12" r="1.5" fill={c}/>
        </svg>
    ),
    lines:  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <line x1="6" y1="10" x2="14" y2="18" stroke={c} strokeWidth="1"/>
            <line x1="14" y1="18" x2="20" y2="12" stroke={c} strokeWidth="1"/>
            <line x1="20" y1="12" x2="26" y2="22" stroke={c} strokeWidth="1"/>
            <line x1="14" y1="18" x2="10" y2="24" stroke={c} strokeWidth="1"/>
            <line x1="20" y1="12" x2="24" y2="8"  stroke={c} strokeWidth="1"/>
        </svg>
    ),
    licorice:  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <line x1="8" y1="10" x2="16" y2="18" stroke={c} strokeWidth="2.5" strokeLinecap="round"/>
            <line x1="16" y1="18" x2="24" y2="12" stroke={c} strokeWidth="2.5" strokeLinecap="round"/>
            <line x1="16" y1="18" x2="14" y2="26" stroke={c} strokeWidth="2.5" strokeLinecap="round"/>
        </svg>
    ),
    "ball-stick":  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <line x1="10" y1="12" x2="22" y2="20" stroke={c} strokeWidth="1.5"/>
            <line x1="10" y1="12" x2="12" y2="24" stroke={c} strokeWidth="1.5"/>
            <circle cx="10" cy="12" r="3.5" fill={c} opacity="0.8"/>
            <circle cx="22" cy="20" r="3" fill={c} opacity="0.6"/>
            <circle cx="12" cy="24" r="2.5" fill={c} opacity="0.7"/>
        </svg>
    ),
    spacefill:  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="12" cy="14" r="6" fill={c} opacity="0.7"/>
            <circle cx="21" cy="12" r="5" fill={c} opacity="0.5"/>
            <circle cx="16" cy="22" r="5.5" fill={c} opacity="0.6"/>
        </svg>
    ),
    vdw:  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="16" cy="16" r="11" fill={c} opacity="0.2" stroke={c} strokeWidth="1"/>
            <path d="M10 20C12 14 16 12 20 16" stroke={c} strokeWidth="1.5" strokeLinecap="round" fill="none"/>
        </svg>
    ),
    sas:  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <ellipse cx="16" cy="16" rx="12" ry="10" fill={c} opacity="0.15" stroke={c} strokeWidth="1" strokeDasharray="3 2"/>
            <path d="M10 18C12 12 20 12 22 18" stroke={c} strokeWidth="1.5" strokeLinecap="round" fill="none"/>
        </svg>
    ),
    ses:  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M6 18Q10 6 16 10Q22 14 26 8" fill="none" stroke={c} strokeWidth="1" strokeDasharray="2 2"/>
            <path d="M6 24Q10 12 16 16Q22 20 26 14" fill={c} opacity="0.15"/>
            <path d="M6 24Q10 12 16 16Q22 20 26 14" fill="none" stroke={c} strokeWidth="1.5"/>
        </svg>
    ),
    "quick-surface":  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="6" y="8" rx="6" ry="6" width="20" height="16" fill={c} opacity="0.2" stroke={c} strokeWidth="1"/>
            <path d="M12 18L16 12L20 18" stroke={c} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
        </svg>
    ),
    "contact-surface":  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="12" cy="16" r="6" fill={c} opacity="0.2" stroke={c} strokeWidth="1"/>
            <circle cx="20" cy="16" r="6" fill={c} opacity="0.2" stroke={c} strokeWidth="1"/>
            <path d="M15 12V20" stroke={c} strokeWidth="1.5" opacity="0.6"/>
        </svg>
    ),
};

// Curated accent colours per style — tuned for visual appeal
const STYLE_COLORS = {
    cartoon:          "#3B82F6",   // blue
    ribbon:           "#8B5CF6",   // violet
    tube:             "#EC4899",   // pink
    trace:            "#F97316",   // orange
    lines:            "#64748B",   // slate
    licorice:         "#10B981",   // emerald
    "ball-stick":     "#06B6D4",   // cyan
    spacefill:        "#EF4444",   // red
    vdw:              "#6366F1",   // indigo
    sas:              "#14B8A6",   // teal
    ses:              "#D946EF",   // fuchsia
    "quick-surface":  "#F59E0B",   // amber
    "contact-surface":"#0EA5E9",   // sky
};

const COLOR_SWATCHES = {
    spectrum:  "linear-gradient(90deg, #EF4444, #F59E0B, #22C55E, #3B82F6, #8B5CF6)",
    chain:     "linear-gradient(90deg, #3B82F6, #10B981, #F59E0B, #EF4444)",
    element:   "linear-gradient(90deg, #64748B, #EF4444, #3B82F6, #FBBF24)",
    uniform:   brand.accent,
    "b-factor":"linear-gradient(90deg, #3B82F6, #22C55E, #EF4444)",
    residue:   "linear-gradient(90deg, #6366F1, #EC4899, #F97316, #10B981)",
};

// ── Sidebar helper components ─────────────────────────────────────────────────

const StyleSection = ({ title, children }) => (
    <div className="p-3" style={{ borderBottom: `1px solid ${brand.border}` }}>
        <h3
            className="text-[11px] font-bold uppercase tracking-wider mb-2"
            style={{ color: pdbColors.sectionTitle, opacity: 0.7 }}
        >
            {title}
        </h3>
        {children}
    </div>
);

const StyleOption = ({ styleKey, title, active, onClick }) => {
    const accent = STYLE_COLORS[styleKey] || "#6b7280";
    const IconFn = STYLE_ICONS[styleKey];
    return (
        <button
            onClick={onClick}
            className="rounded-lg p-1.5 flex flex-col items-center gap-0.5 transition-all w-full cursor-pointer group"
            style={active ? {
                border: `1.5px solid ${pdbColors.activeOption}`,
                background: pdbColors.activeOptionBg,
                boxShadow: `0 0 0 2px ${pdbColors.activeOptionRing}33`,
            } : {
                border: `1px solid transparent`,
                background: "transparent",
            }}
        >
            <div
                className="w-full aspect-square rounded flex items-center justify-center transition-colors"
                style={{
                    background: active ? `${accent}15` : "#f5f5f5",
                }}
            >
                {IconFn ? (
                    <div style={{ width: "70%", height: "70%" }}>
                        {IconFn(active ? accent : "#9ca3af")}
                    </div>
                ) : (
                    <div
                        className="w-5 h-5 rounded-full"
                        style={{ background: active ? accent : "#d1d5db" }}
                    />
                )}
            </div>
            <span
                className="text-[9px] font-semibold text-center w-full truncate leading-tight"
                style={{ color: active ? pdbColors.activeOption : "#6b7280" }}
            >
                {title}
            </span>
        </button>
    );
};

const ColorOption = ({ colorKey, title, active, onClick }) => {
    const swatch = COLOR_SWATCHES[colorKey] || "#d1d5db";
    return (
        <button
            onClick={onClick}
            className="rounded-lg p-1.5 flex flex-col items-center gap-0.5 transition-all w-full cursor-pointer"
            style={active ? {
                border: `1.5px solid ${pdbColors.activeOption}`,
                background: pdbColors.activeOptionBg,
                boxShadow: `0 0 0 2px ${pdbColors.activeOptionRing}33`,
            } : {
                border: `1px solid transparent`,
                background: "transparent",
            }}
        >
            <div
                className="w-full rounded overflow-hidden"
                style={{ height: 20 }}
            >
                <div
                    className="w-full h-full rounded"
                    style={{ background: swatch }}
                />
            </div>
            <span
                className="text-[9px] font-semibold text-center w-full truncate leading-tight"
                style={{ color: active ? pdbColors.activeOption : "#6b7280" }}
            >
                {title}
            </span>
        </button>
    );
};

// ── Crown badge (decorative) ──────────────────────────────────────────────────

const CrownBadge = () => (
    <span
        className="inline-flex items-center justify-center rounded-full"
        style={{ width: 18, height: 18, background: pdbColors.crownBadge }}
    >
        <svg viewBox="0 0 16 16" width="11" height="11" fill="white">
            <path d="M2 12h12L13 5l-3 3-2-4-2 4-3-3z" />
        </svg>
    </span>
);

// ── Edit panel slider ─────────────────────────────────────────────────────────

const EditPanelSlider = ({ label, value, onChange, min = 0, max = 100, badge = false }) => {
    const pct = ((value - min) / (max - min)) * 100;
    return (
        <div>
            <div className="flex items-center gap-1.5 mb-2">
                <span className="text-xs font-semibold" style={{ color: "#374151" }}>{label}</span>
                {badge && <CrownBadge />}
            </div>
            <div className="flex items-center gap-3">
                <input
                    type="number"
                    min={min}
                    max={max}
                    value={value}
                    onChange={(e) => {
                        const v = Math.max(min, Math.min(max, Number(e.target.value) || 0));
                        onChange(v);
                    }}
                    className="w-14 text-center text-sm font-medium border rounded-lg py-1.5 focus:outline-none"
                    style={{ borderColor: brand.border }}
                />
                <input
                    type="range"
                    min={min}
                    max={max}
                    value={value}
                    onChange={(e) => onChange(Number(e.target.value))}
                    className="flex-1 h-1.5 rounded-full appearance-none cursor-pointer"
                    style={{
                        background: `linear-gradient(to right, ${pdbColors.sliderFill} ${pct}%, ${pdbColors.sliderTrack} ${pct}%)`,
                        accentColor: pdbColors.sliderFill,
                    }}
                />
            </div>
        </div>
    );
};

// ── Colour swatch row ─────────────────────────────────────────────────────────

const OVERLAY_SWATCHES = [
    "#3B82F6", // blue
    "#8B5CF6", // purple
    "#EC4899", // pink
    "#EF4444", // red
    "#F97316", // orange
    "#FBBF24", // amber
    "#22C55E", // green
];

const ColorSwatchRow = ({ activeColor, onSelect }) => (
    <div className="flex items-center gap-2 flex-wrap">
        {OVERLAY_SWATCHES.map((c) => (
            <button
                key={c}
                onClick={() => onSelect(c)}
                className="w-8 h-8 rounded-md cursor-pointer transition-all"
                style={{
                    background: c,
                    outline: activeColor === c ? `2.5px solid ${c}` : "none",
                    outlineOffset: activeColor === c ? "2px" : "0",
                    transform: activeColor === c ? "scale(1.1)" : "scale(1)",
                }}
            />
        ))}
        <button
            className="w-8 h-8 rounded-md border-2 border-dashed flex items-center justify-center text-gray-400 hover:text-gray-600 hover:border-gray-400 transition-colors cursor-pointer"
            style={{ borderColor: "#D1D5DB" }}
            title="Custom colour (coming soon)"
        >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M7 2v10M2 7h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
        </button>
    </div>
);

export default ProteinViewerModal;