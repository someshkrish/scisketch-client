import React, { useState, useEffect, useRef, useCallback } from "react";
import { X, Camera, RefreshCw, Search } from "lucide-react";
import { brand, pdb as pdbColors } from "../../../theme/colors";

// ── 3Dmol style & colour mappings ─────────────────────────────────────────────

const STRUCTURE_STYLES = [
    { key: "cartoon",    label: "Cartoon" },
    { key: "spacefill",  label: "Spacefill" },
    { key: "ball-stick", label: "Ball & Stick" },
    { key: "surface",    label: "Surface" },
    { key: "licorice",   label: "Licorice" },
    { key: "ribbon",     label: "Ribbon" },
];

const COLOR_STYLES = [
    { key: "spectrum",  label: "Spectrum" },
    { key: "chain",     label: "Chain" },
    { key: "element",   label: "Element" },
    { key: "uniform",   label: "Uniform" },
    { key: "b-factor",  label: "B-Factor" },
    { key: "residue",   label: "Residue" },
];

/** Build a 3Dmol colour spec from a colorStyle key */
const buildColorProp = (colorKey) => {
    switch (colorKey) {
        case "spectrum":  return "spectrum";
        case "chain":     return "chain";
        case "element":   return "default";       // Jmol / CPK element colouring
        case "uniform":   return brand.accent;     // single brand green
        case "b-factor":  return "b";
        case "residue":   return "residueType";
        default:          return "spectrum";
    }
};

/** Apply structure + colour to the viewer */
const applyStyle = (viewer, structKey, colorKey) => {
    if (!viewer) return;

    const color = buildColorProp(colorKey);

    // Remove any existing surface
    viewer.removeAllSurfaces();

    switch (structKey) {
        case "cartoon":
            viewer.setStyle({}, { cartoon: { color } });
            break;
        case "spacefill":
            viewer.setStyle({}, { sphere: { color } });
            break;
        case "ball-stick":
            viewer.setStyle({}, { stick: { color }, sphere: { scale: 0.3, color } });
            break;
        case "surface":
            viewer.setStyle({}, { cartoon: { color, opacity: 0.3 } });
            viewer.addSurface(
                window.$3Dmol?.SurfaceType?.VDW ?? 1,
                { opacity: 0.85, color: typeof color === "string" && color.startsWith("#") ? color : undefined },
                {}
            );
            break;
        case "licorice":
            viewer.setStyle({}, { stick: { radius: 0.15, color } });
            break;
        case "ribbon":
            viewer.setStyle({}, { cartoon: { style: "ribbon", color } });
            break;
        default:
            viewer.setStyle({}, { cartoon: { color } });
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

    // ── Re-apply style when user changes structure/color ──────────────────────
    useEffect(() => {
        if (viewerRef.current && structureInfo) {
            applyStyle(viewerRef.current, structureStyle, colorStyle);
        }
    }, [structureStyle, colorStyle, structureInfo]);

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

    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm"
            onClick={(e) => e.target === e.currentTarget && onClose()}
        >
            <div
                className="bg-white rounded-2xl shadow-2xl w-[95vw] max-w-5xl flex flex-col overflow-hidden"
                style={{ height: "85vh" }}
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

                    <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition-colors text-gray-500">
                        <X size={20} />
                    </button>
                </div>

                {/* ── Body ── */}
                <div className="flex overflow-hidden" style={{ flex: "1 1 0", minHeight: 0 }}>

                    {/* Sidebar — Style Controls */}
                    <div
                        className="w-[280px] flex flex-col shrink-0 overflow-y-auto"
                        style={{ borderRight: `1px solid ${brand.border}` }}
                    >
                        <StyleSection title="Structure Style">
                            <div className="grid grid-cols-2 gap-2">
                                {STRUCTURE_STYLES.map(s => (
                                    <StyleOption
                                        key={s.key}
                                        title={s.label}
                                        active={structureStyle === s.key}
                                        onClick={() => setStructureStyle(s.key)}
                                    />
                                ))}
                            </div>
                        </StyleSection>

                        <StyleSection title="Color Style">
                            <div className="grid grid-cols-2 gap-2">
                                {COLOR_STYLES.map(c => (
                                    <StyleOption
                                        key={c.key}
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
                        style={{ position: "relative" }}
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

// ── Sidebar helper components ─────────────────────────────────────────────────

const StyleSection = ({ title, children }) => (
    <div className="p-3" style={{ borderBottom: `1px solid ${brand.border}` }}>
        <h3
            className="text-xs font-semibold mb-2"
            style={{ color: pdbColors.sectionTitle }}
        >
            {title}
        </h3>
        {children}
    </div>
);

const StyleOption = ({ title, active, onClick }) => (
    <button
        onClick={onClick}
        className="border rounded-lg p-2 flex flex-col items-center gap-1 transition-all w-full text-left cursor-pointer"
        style={active ? {
            borderColor: pdbColors.activeOption,
            background: pdbColors.activeOptionBg,
            boxShadow: `0 0 0 1px ${pdbColors.activeOptionRing}`,
        } : {
            borderColor: brand.border,
        }}
    >
        <div
            className="h-8 w-full rounded"
            style={{ background: active ? pdbColors.activeOptionBg : "#f3f4f6" }}
        />
        <span
            className="text-[10px] font-medium text-center w-full truncate"
            style={{ color: active ? pdbColors.activeOption : "#4b5563" }}
        >
            {title}
        </span>
    </button>
);

export default ProteinViewerModal;