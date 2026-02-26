import React, { useState, useEffect, useRef, useCallback } from "react";
import { X, Camera, RefreshCw, Search, Maximize2, Minimize2 } from "lucide-react";
import { brand, pdb as pdbColors } from "../../../theme/colors";

// ── Structure style & colour-scheme lists ─────────────────────────────────────

const STRUCTURE_STYLES = [
    // Representations

    { key: "ribbon",            label: "Ribbon" },
    { key: "tube",              label: "Tube" },
    { key: "trace",             label: "Trace" },
    { key: "lines",             label: "Lines" },
    { key: "licorice",          label: "Licorice" },
    { key: "ball-stick",        label: "Ball & Stick" },
    { key: "spacefill",         label: "Spacefill" },
    // Surfaces
    { key: "vdw",               label: "Van Der Waals" },
    { key: "sas",               label: "SAS" },
    { key: "ses",               label: "SES" },
    { key: "quick-surface",     label: "Quick Surface" },
    { key: "contact-surface",   label: "Contact Surface" },
];

const COLOR_STYLES = [
    { key: "spectrum",  label: "Spectrum" },
    { key: "chain",     label: "Chain" },
    { key: "element",   label: "Element" },
    { key: "uniform",   label: "Uniform" },
    { key: "b-factor",  label: "B-Factor" },
    { key: "residue",   label: "Residue" },
];

const BORDER_STYLES = [
    { key: "none",  label: "None" },
    { key: "thin",  label: "Thin" },
    { key: "thick", label: "Thick" },
];

const SHADING_STYLES = [
    { key: "flat",   label: "Flat" },
    { key: "toon",   label: "Toon" },
    { key: "xray",   label: "X-Ray" },
    { key: "glossy", label: "Glossy" },
    { key: "matte",  label: "Matte" },
    { key: "ssao",   label: "SSAO" },
    { key: "bloom",  label: "Bloom" },
];

// ── Raw Mol* representation + colour-theme maps ──────────────────────────────

/**
 * Map our style keys → raw Mol* representation type name.
 * These are passed to `addRepresentation({ type: ... })` via the raw PluginContext.
 */
const MOLSTAR_REP_MAP = {

    ribbon:           "cartoon",      // cartoon with ribbon-like params
    tube:             "putty",
    trace:            "backbone",
    lines:            "line",
    licorice:         "ball-and-stick",
    "ball-stick":     "ball-and-stick",
    spacefill:        "spacefill",
    vdw:              "molecular-surface",
    sas:              "molecular-surface",
    ses:              "molecular-surface",
    "quick-surface":  "gaussian-surface",
    "contact-surface":"molecular-surface",
};

/** Extra typeParams per style for differentiation */
const MOLSTAR_REP_PARAMS = {

    ribbon:           { sizeFactor: 0.2 },
    tube:             {},
    trace:            {},
    lines:            {},
    licorice:         { sizeFactor: 0.15 },
    "ball-stick":     {},
    spacefill:        {},
    vdw:              { includeParent: true, quality: "medium" },
    sas:              { probeRadius: 1.4, includeParent: true, quality: "medium" },
    ses:              { probeRadius: 1.4, includeParent: true, quality: "medium" },
    "quick-surface":  { smoothness: 1.5, radiusOffset: 1 },
    "contact-surface":{ probeRadius: 0, includeParent: true, quality: "medium" },
};

/** Map our colour keys → Mol* colorTheme names */
const MOLSTAR_COLOR_MAP = {
    spectrum:   "sequence-id",
    chain:      "chain-id",
    element:    "element-symbol",
    uniform:    "uniform",
    "b-factor": "uncertainty",
    residue:    "residue-name",
};

// ── Direct Mol* imports (replaces CDN-loaded PDBe-Molstar) ────────────────────
import { createPluginUI } from 'molstar/lib/mol-plugin-ui';
import { DefaultPluginUISpec } from 'molstar/lib/mol-plugin-ui/spec';
import { renderReact18 } from 'molstar/lib/mol-plugin-ui/react18';
import { PluginConfig } from 'molstar/lib/mol-plugin/config';
import { DownloadStructure } from 'molstar/lib/mol-plugin-state/actions/structure';
import { BuiltInTrajectoryFormat } from 'molstar/lib/mol-plugin-state/formats/trajectory';
import { Asset } from 'molstar/lib/mol-util/assets';
import { Color } from 'molstar/lib/mol-util/color';
import 'molstar/lib/mol-plugin-ui/skin/light.scss';

// ── Raw Mol* representation helper ────────────────────────────────────────────

/**
 * Apply a representation + color theme.
 * 
 * Strategy:
 * - Both style and color changes use raw Mol* state tree traversal.
 * - We find existing representation nodes and update them in-place
 *   via plugin.build().to(ref).update().commit()
 * - Color overlay uses the pdbe-molstar visual.select() API
 */

async function applyStyle(plugin, structKey) {
    if (!plugin) return;

    const repType = MOLSTAR_REP_MAP[structKey] || "cartoon";  // fallback to Mol* cartoon type for ribbon
    const repParams = MOLSTAR_REP_PARAMS[structKey] || {};

    try {
        // Find all representation nodes in the state tree and update their type
        const state = plugin.state.data;
        const cells = state.cells;
        if (!cells) return;

        const build = plugin.build();
        let hasUpdates = false;

        cells.forEach((cell, ref) => {
            const transform = cell?.transform;
            if (!transform) return;

            const transformerId = transform.transformer?.id;
            if (!transformerId) return;

            // Match representation transforms
            if (transformerId.includes("representation") || 
                transformerId === "ms-plugin.structure-representation-3d") {
                
                const params = transform.params;
                if (params && params.type) {
                    build.to(ref).update({
                        ...params,
                        type: {
                            name: repType,
                            params: {
                                ...((params.type && params.type.params) || {}),
                                ...repParams,
                            },
                        },
                    });
                    hasUpdates = true;
                }
            }
        });

        if (hasUpdates) {
            await build.commit();
        }
    } catch (e) {
        console.error("[Mol*] applyStyle error:", e);
    }
}

async function applyColor(plugin, colorKey, overlayColor) {
    if (!plugin) return;

    try {
        const colorThemeName = overlayColor ? "uniform" : (MOLSTAR_COLOR_MAP[colorKey] || "sequence-id");

        // Build color params for uniform overlay
        let extraColorParams = {};
        if (overlayColor) {
            const hex = overlayColor.replace("#", "");
            const r = parseInt(hex.substring(0, 2), 16);
            const g = parseInt(hex.substring(2, 4), 16);
            const b = parseInt(hex.substring(4, 6), 16);
            extraColorParams = { value: Color.fromRgb(r, g, b) };
        }

        // Find all representation nodes in the state tree and update their colorTheme
        const state = plugin.state.data;
        const cells = state.cells;

        if (!cells) return;

        const build = plugin.build();
        let hasUpdates = false;

        cells.forEach((cell, ref) => {
            const transform = cell?.transform;
            if (!transform) return;

            const transformerId = transform.transformer?.id;
            if (!transformerId) return;

            if (transformerId.includes("representation") || 
                transformerId === "ms-plugin.structure-representation-3d") {
                
                const params = transform.params;
                if (params && params.colorTheme) {
                    build.to(ref).update({
                        ...params,
                        colorTheme: {
                            name: colorThemeName,
                            params: extraColorParams,
                        },
                    });
                    hasUpdates = true;
                }
            }
        });

        if (hasUpdates) {
            await build.commit();
        }
    } catch (e) {
        console.error("[Mol*] applyColor error:", e);
    }
}

// ── Apply border (outline) via Mol* postprocessing ────────────────────────────

function applyBorder(plugin, borderKey, borderColor, borderSoftness, borderTransparent) {
    if (!plugin?.canvas3d) return;
    try {
        const pp = plugin.canvas3d.props.postprocessing || {};
        let outlineSetting;
        if (borderKey === "none") {
            outlineSetting = { name: "off", params: {} };
        } else {
            const hex = (borderColor || "#000000").replace("#", "");
            const r = parseInt(hex.substring(0, 2), 16);
            const g = parseInt(hex.substring(2, 4), 16);
            const b = parseInt(hex.substring(4, 6), 16);
            outlineSetting = {
                name: "on",
                params: {
                    scale: borderKey === "thick" ? 3 : 1,
                    threshold: borderSoftness,
                    color: Color.fromRgb(r, g, b),
                    includeTransparent: borderTransparent,
                },
            };
        }
        plugin.canvas3d.setProps({
            postprocessing: { ...pp, outline: outlineSetting },
        });
    } catch (e) {
        console.error("[Mol*] applyBorder error:", e);
    }
}

// ── Apply shading via per-rep params + postprocessing ─────────────────────────

async function applyShading(plugin, shadingKey, opts = {}) {
    if (!plugin) return;
    try {
        const isToon = shadingKey === "toon";
        const isXray = shadingKey === "xray";
        const isGlossy = shadingKey === "glossy";
        const isMatte = shadingKey === "matte";
        const isSsao = shadingKey === "ssao";
        const isBloom = shadingKey === "bloom";

        // ── Renderer-level settings ──
        if (plugin.canvas3d) {
            const renderer = plugin.canvas3d.props.renderer || {};
            plugin.canvas3d.setProps({
                renderer: { ...renderer, celSteps: isToon ? 3 : 0 },
            });

            // ── Postprocessing: SSAO / Bloom ──
            const pp = plugin.canvas3d.props.postprocessing || {};
            const ssaoSetting = isSsao
                ? { name: "on", params: { samples: opts.ssaoSamples || 32, radius: opts.ssaoRadius || 5, bias: 0.8, blurKernelSize: 15, blurDepthBias: 0.5, resolutionScale: 1, color: Color(0x000000), transparentThreshold: 0.4 } }
                : { name: "off", params: {} };
            const bloomSetting = isBloom
                ? { name: "on", params: { strength: opts.bloomStrength ?? 1.0, radius: 0.4, threshold: opts.bloomThreshold ?? 0.8, mode: "luminosity" } }
                : { name: "off", params: {} };
            plugin.canvas3d.setProps({
                postprocessing: { ...pp, occlusion: ssaoSetting, bloom: bloomSetting },
            });
        }

        // ── Per-representation settings ──
        const state = plugin.state.data;
        const cells = state.cells;
        if (!cells) return;

        const build = plugin.build();
        let hasUpdates = false;

        // Build material overrides
        let materialOverride = undefined;
        if (isGlossy) materialOverride = { metalness: opts.glossyMetalness ?? 0.8, roughness: opts.glossyRoughness ?? 0.15, bumpiness: 0 };
        else if (isMatte) materialOverride = { metalness: 0, roughness: 1.0, bumpiness: 0 };

        cells.forEach((cell, ref) => {
            const transform = cell?.transform;
            if (!transform) return;
            const tid = transform.transformer?.id;
            if (!tid) return;
            if (tid.includes("representation") || tid === "ms-plugin.structure-representation-3d") {
                const params = transform.params;
                if (params && params.type) {
                    const typeParams = (params.type.params) || {};
                    const update = {
                        ...params,
                        type: {
                            ...params.type,
                            params: {
                                ...typeParams,
                                flatShaded: false,
                                celShaded: isToon,
                                xrayShaded: isXray ? "inverted" : false,
                                alpha: isXray ? (opts.xrayOpacity ?? 0.5) : 1,
                                ...(materialOverride ? { material: materialOverride } : {}),
                            },
                        },
                    };
                    build.to(ref).update(update);
                    hasUpdates = true;
                }
            }
        });

        if (hasUpdates) await build.commit();
    } catch (e) {
        console.error("[Mol*] applyShading error:", e);
    }
}

// ── Helper: extract structure info from Mol* internals ────────────────────────

function extractStructureInfo(plugin, id) {
    const fallback = { id: id.toUpperCase(), atomCount: 0, chainCount: 0, chains: "—" };
    try {
        const structures = plugin?.managers?.structure?.hierarchy?.current?.structures;
        if (!structures || structures.length === 0) return fallback;

        const model = structures[0].model?.cell?.obj?.data;
        if (!model) return fallback;

        const atoms = model.atomicHierarchy;
        let atomCount = 0;
        const chainSet = new Set();
        if (atoms) {
            atomCount = atoms.atoms._rowCount || 0;
            const chainIds = atoms.chains.auth_asym_id;
            if (chainIds) {
                for (let i = 0; i < chainIds.rowCount; i++) {
                    chainSet.add(chainIds.value(i));
                }
            }
        }
        return {
            id: id.toUpperCase(),
            atomCount,
            chainCount: chainSet.size,
            chains: [...chainSet].join(", ") || "—",
        };
    } catch {
        return fallback;
    }
}

// ── Component ─────────────────────────────────────────────────────────────────

const ProteinViewerModal = ({ isOpen, onClose, onInsert }) => {
    const [pdbId, setPdbId]                   = useState("1CRN");
    const [isLoading, setIsLoading]           = useState(false);
    const [error, setError]                   = useState(null);
    const [structureInfo, setStructureInfo]    = useState(null);
    const [structureStyle, setStructureStyle]  = useState("ribbon");
    const [colorStyle, setColorStyle]          = useState("spectrum");
    const [borderStyle, setBorderStyle]        = useState("none");
    const [shadingStyle, setShadingStyle]      = useState("flat");
    const [isExpanded, setIsExpanded]          = useState(false);

    // ── Edit panel state ──────────────────────────────────────────────────────
    const EDIT_DEFAULTS = { overlayColor: null, transparency: 76, saturation: 100, glow: 0 };
    const [overlayColor, setOverlayColor]     = useState(EDIT_DEFAULTS.overlayColor);
    const [transparency, setTransparency]     = useState(EDIT_DEFAULTS.transparency);
    const [saturation, setSaturation]         = useState(EDIT_DEFAULTS.saturation);
    const [glow, setGlow]                     = useState(EDIT_DEFAULTS.glow);

    // ── Border sub-controls ──────────────────────────────────────────────────
    const [borderColor, setBorderColor]             = useState("#000000");
    const [borderSoftness, setBorderSoftness]       = useState(33);
    const [borderTransparent, setBorderTransparent] = useState(true);

    // ── Shading sub-controls ─────────────────────────────────────────────────
    const [ssaoRadius, setSsaoRadius]           = useState(5);
    const [ssaoSamples, setSsaoSamples]         = useState(32);
    const [bloomStrength, setBloomStrength]      = useState(100);
    const [bloomThreshold, setBloomThreshold]    = useState(80);
    const [glossyMetalness, setGlossyMetalness]  = useState(80);
    const [glossyRoughness, setGlossyRoughness]  = useState(15);
    const [xrayOpacity, setXrayOpacity]          = useState(50);

    const resetEditStyles = () => {
        setOverlayColor(EDIT_DEFAULTS.overlayColor);
        setTransparency(EDIT_DEFAULTS.transparency);
        setSaturation(EDIT_DEFAULTS.saturation);
        setGlow(EDIT_DEFAULTS.glow);
        setBorderStyle("none");
        setBorderColor("#000000");
        setBorderSoftness(33);
        setBorderTransparent(true);
        setShadingStyle("flat");
        setSsaoRadius(5); setSsaoSamples(32);
        setBloomStrength(100); setBloomThreshold(80);
        setGlossyMetalness(80); setGlossyRoughness(15);
        setXrayOpacity(50);
    };

    const viewerWrapperRef   = useRef(null);
    const viewerContainerRef = useRef(null);
    const instanceRef        = useRef(null);
    const initAttemptedRef   = useRef(false);
    const currentPdbRef      = useRef(null);
    const structReadyRef     = useRef(false); // true once first structure has finished loading

    // ── Cleanup on close ──────────────────────────────────────────────────────
    useEffect(() => {
        if (!isOpen) {
            if (instanceRef.current) {
                instanceRef.current.dispose();
            }
            instanceRef.current = null;
            initAttemptedRef.current = false;
            currentPdbRef.current = null;
            structReadyRef.current = false;
            if (viewerContainerRef.current) {
                viewerContainerRef.current.innerHTML = "";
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

    // ── Re-apply style when user changes representation ──────────────────────
    useEffect(() => {
        if (!structReadyRef.current || !instanceRef.current) return;
        applyStyle(instanceRef.current, structureStyle).then(() => {
            applyColor(instanceRef.current, colorStyle, overlayColor);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [structureStyle]);

    // ── Re-apply color when user changes color or overlay ─────────────────────
    useEffect(() => {
        if (!structReadyRef.current || !instanceRef.current) return;
        applyColor(instanceRef.current, colorStyle, overlayColor);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [colorStyle, overlayColor]);

    // ── Re-apply border when border style or sub-controls change ──────────────
    useEffect(() => {
        if (!structReadyRef.current || !instanceRef.current) return;
        applyBorder(instanceRef.current, borderStyle, borderColor, borderSoftness / 100, borderTransparent);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [borderStyle, borderColor, borderSoftness, borderTransparent]);

    // ── Re-apply shading when shading style or sub-controls change ────────────
    useEffect(() => {
        if (!structReadyRef.current || !instanceRef.current) return;
        applyShading(instanceRef.current, shadingStyle, {
            ssaoRadius, ssaoSamples,
            bloomStrength: bloomStrength / 100, bloomThreshold: bloomThreshold / 100,
            glossyMetalness: glossyMetalness / 100, glossyRoughness: glossyRoughness / 100,
            xrayOpacity: xrayOpacity / 100,
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [shadingStyle, ssaoRadius, ssaoSamples, bloomStrength, bloomThreshold, glossyMetalness, glossyRoughness, xrayOpacity]);

    // ── Helper: load a PDB structure into the plugin ──────────────────────────
    const loadStructure = useCallback(async (plugin, id) => {
        const url = `https://files.rcsb.org/download/${id.toUpperCase()}.cif`;
        const data = await plugin.builders.data.download(
            { url: Asset.Url(url), isBinary: false },
            { state: { isGhost: true } }
        );
        const trajectory = await plugin.builders.structure.parseTrajectory(data, 'mmcif');
        await plugin.builders.structure.hierarchy.applyPreset(trajectory, 'default', {
            showUnitcell: false,
            representationPreset: 'auto',
        });
    }, []);

    // ── Initialize Mol* viewer ────────────────────────────────────────────────
    const initViewer = useCallback(async () => {
        try {
            const el = viewerContainerRef.current;
            if (!el || !document.body.contains(el)) return;

            el.innerHTML = "";

            // Extra frame to ensure React has finished rendering
            await new Promise(r => requestAnimationFrame(r));
            if (!document.body.contains(el)) return;

            setIsLoading(true);
            setError(null);

            const spec = DefaultPluginUISpec();
            // Hide all default UI panels — we have our own
            spec.layout = {
                initial: {
                    isExpanded: false,
                    showControls: false,
                    controlsDisplay: 'reactive',
                },
            };
            spec.config = [
                [PluginConfig.Viewport.ShowExpand, false],
                [PluginConfig.Viewport.ShowControls, false],
                [PluginConfig.Viewport.ShowSelectionMode, false],
                [PluginConfig.Viewport.ShowAnimation, false],
            ];

            const plugin = await createPluginUI({
                target: el,
                spec,
                render: renderReact18,
            });

            // Set white background
            const renderer = plugin.canvas3d?.props?.renderer;
            if (renderer) {
                plugin.canvas3d.setProps({
                    renderer: { ...renderer, backgroundColor: Color(0xFFFFFF) },
                });
            }

            instanceRef.current = plugin;
            currentPdbRef.current = pdbId.toUpperCase();

            // Load the default PDB structure
            await loadStructure(plugin, pdbId);

            // Wait for structure hierarchy to populate
            await new Promise(r => setTimeout(r, 500));

            setStructureInfo(extractStructureInfo(plugin, pdbId));

            structReadyRef.current = true;
            setIsLoading(false);
        } catch (e) {
            console.error("[Mol*] Init failed:", e);
            setError("Failed to initialize Mol* viewer. Please refresh and try again.");
            setIsLoading(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pdbId]);

    // ── Load a different PDB ──────────────────────────────────────────────────
    const loadPdb = useCallback(async (id) => {
        const plugin = instanceRef.current;
        if (!plugin || !id) return;

        setIsLoading(true);
        setError(null);
        setStructureInfo(null);
        structReadyRef.current = false;

        try {
            // Clear existing data
            await plugin.clear();

            // Load new structure
            await loadStructure(plugin, id);

            currentPdbRef.current = id.toUpperCase();

            // Wait for hierarchy
            await new Promise(r => setTimeout(r, 500));

            setStructureInfo(extractStructureInfo(plugin, id));

            // Apply current style, color, border, and shading
            await applyStyle(plugin, structureStyle);
            await applyColor(plugin, colorStyle, overlayColor);
            applyBorder(plugin, borderStyle, borderColor, borderSoftness / 100, borderTransparent);
            await applyShading(plugin, shadingStyle, {
                ssaoRadius, ssaoSamples,
                bloomStrength: bloomStrength / 100, bloomThreshold: bloomThreshold / 100,
                glossyMetalness: glossyMetalness / 100, glossyRoughness: glossyRoughness / 100,
                xrayOpacity: xrayOpacity / 100,
            });

            structReadyRef.current = true;
        } catch (e) {
            console.error("[Mol*] load error:", e);
            setError("Please ensure the Protein ID is valid and try again.");
        } finally {
            setIsLoading(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [structureStyle, colorStyle, overlayColor, transparency, borderStyle, borderColor, borderSoftness, borderTransparent, shadingStyle, ssaoRadius, ssaoSamples, bloomStrength, bloomThreshold, glossyMetalness, glossyRoughness, xrayOpacity, loadStructure]);

    const handleSearch = (e) => {
        e.preventDefault();
        const t = pdbId.trim();
        if (t) loadPdb(t);
    };

    const handleSnapshot = useCallback(async () => {
        const plugin = instanceRef.current;
        if (!plugin) return;
        try {
            let dataUrl;

            if (plugin?.helpers?.viewportScreenshot) {
                dataUrl = await plugin.helpers.viewportScreenshot.getImageDataUri({
                    transparent: false,
                });
            }

            if (!dataUrl && plugin?.canvas3d) {
                plugin.canvas3d.commit(true);
                const canvas = plugin.canvas3d.webgl?.gl?.canvas;
                if (canvas && canvas.toDataURL) {
                    dataUrl = canvas.toDataURL("image/png");
                }
            }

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
            console.error("[Mol*] Snapshot error:", e);
            setError("Failed to capture snapshot. Please try again.");
        }
    }, [pdbId, onInsert]);

    const toggleExpand = useCallback(() => {
        setIsExpanded(prev => !prev);
        setTimeout(() => {
            if (instanceRef.current?.canvas3d) {
                instanceRef.current.canvas3d.handleResize();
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
                                {structureInfo.atomCount > 0 && (
                                    <span>{structureInfo.atomCount.toLocaleString()} atoms</span>
                                )}
                                {structureInfo.chainCount > 0 && (
                                    <span>{structureInfo.chainCount} chain(s): {structureInfo.chains}</span>
                                )}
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

                        <StyleSection title="Border Style">
                            <div className="grid grid-cols-3 gap-1.5">
                                {BORDER_STYLES.map(b => (
                                    <StyleOption
                                        key={b.key}
                                        styleKey={b.key}
                                        title={b.label}
                                        active={borderStyle === b.key}
                                        onClick={() => setBorderStyle(b.key)}
                                    />
                                ))}
                            </div>
                        </StyleSection>

                        <StyleSection title="Shading Style">
                            <div className="grid grid-cols-3 gap-1.5">
                                {SHADING_STYLES.map(s => (
                                    <StyleOption
                                        key={s.key}
                                        styleKey={s.key}
                                        title={s.label}
                                        active={shadingStyle === s.key}
                                        onClick={() => setShadingStyle(s.key)}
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
                            right-click to pan the 3D structure. Powered by Mol*.
                        </div>
                    </div>

                    {/* Viewer area */}
                    <div
                        ref={viewerWrapperRef}
                        className="flex-1 bg-white min-w-0 overflow-hidden"
                        style={{
                            position: "relative",
                            filter: `saturate(${saturation / 100}) drop-shadow(0 0 ${glow * 0.4}px ${overlayColor || pdbColors.sliderFill})`,
                            transition: "filter 0.25s ease",
                        }}
                    >
                        <div
                            ref={viewerContainerRef}
                            style={{
                                display: "block",
                                overflow: "hidden",
                                width: "100%",
                                height: "100%",
                                position: "relative",
                            }}
                        />
                        {/* Hide Mol*'s default UI panels — we have our own */}
                        <style>{`
                            .msp-plugin .msp-layout-expanded { display: none !important; }
                            .msp-plugin .msp-viewport-controls { display: none !important; }
                            .msp-plugin .msp-left-panel-controls { display: none !important; }
                            .msp-plugin .msp-plugin-content { left: 0 !important; }
                            .msp-plugin .msp-layout-top { display: none !important; }
                            .msp-plugin .msp-layout-bottom { display: none !important; }
                        `}</style>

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

                        <div className="px-4 py-3" style={{ borderBottom: `1px solid ${brand.border}` }}>
                            <EditPanelSlider
                                label="Transparency"
                                value={transparency}
                                onChange={setTransparency}
                                min={0}
                                max={100}
                            />
                        </div>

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

                        {/* ── Border Controls (visible when border is active) ── */}
                        {borderStyle !== "none" && (
                            <>
                                <div className="px-4 py-3" style={{ borderBottom: `1px solid ${brand.border}` }}>
                                    <div className="flex items-center gap-1.5 mb-2.5">
                                        <span className="text-xs font-semibold" style={{ color: "#374151" }}>Border Color</span>
                                    </div>
                                    <ColorSwatchRow
                                        activeColor={borderColor}
                                        onSelect={(c) => setBorderColor(c)}
                                        palette={BORDER_SWATCHES}
                                    />
                                </div>

                                <div className="px-4 py-3" style={{ borderBottom: `1px solid ${brand.border}` }}>
                                    <EditPanelSlider
                                        label="Softness"
                                        value={borderSoftness}
                                        onChange={setBorderSoftness}
                                        min={0}
                                        max={100}
                                    />
                                </div>

                                <div className="px-4 py-3" style={{ borderBottom: `1px solid ${brand.border}` }}>
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-semibold" style={{ color: "#374151" }}>Include Transparent</span>
                                        <button
                                            onClick={() => setBorderTransparent(v => !v)}
                                            className="relative w-9 h-5 rounded-full transition-colors cursor-pointer"
                                            style={{ background: borderTransparent ? pdbColors.sliderFill : "#D1D5DB" }}
                                        >
                                            <span
                                                className="absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform"
                                                style={{ transform: borderTransparent ? "translateX(16px)" : "translateX(0)" }}
                                            />
                                        </button>
                                    </div>
                                </div>
                            </>
                        )}

                        {/* ── Shading Controls (conditional per shading style) ── */}
                        {shadingStyle === "ssao" && (
                            <>
                                <div className="px-4 py-3" style={{ borderBottom: `1px solid ${brand.border}` }}>
                                    <EditPanelSlider
                                        label="SSAO Radius"
                                        value={ssaoRadius}
                                        onChange={setSsaoRadius}
                                        min={1}
                                        max={15}
                                    />
                                </div>
                                <div className="px-4 py-3" style={{ borderBottom: `1px solid ${brand.border}` }}>
                                    <EditPanelSlider
                                        label="SSAO Samples"
                                        value={ssaoSamples}
                                        onChange={setSsaoSamples}
                                        min={16}
                                        max={64}
                                    />
                                </div>
                            </>
                        )}

                        {shadingStyle === "bloom" && (
                            <>
                                <div className="px-4 py-3" style={{ borderBottom: `1px solid ${brand.border}` }}>
                                    <EditPanelSlider
                                        label="Bloom Strength"
                                        value={bloomStrength}
                                        onChange={setBloomStrength}
                                        min={0}
                                        max={300}
                                    />
                                </div>
                                <div className="px-4 py-3" style={{ borderBottom: `1px solid ${brand.border}` }}>
                                    <EditPanelSlider
                                        label="Bloom Threshold"
                                        value={bloomThreshold}
                                        onChange={setBloomThreshold}
                                        min={0}
                                        max={100}
                                    />
                                </div>
                            </>
                        )}

                        {shadingStyle === "glossy" && (
                            <>
                                <div className="px-4 py-3" style={{ borderBottom: `1px solid ${brand.border}` }}>
                                    <EditPanelSlider
                                        label="Metalness"
                                        value={glossyMetalness}
                                        onChange={setGlossyMetalness}
                                        min={0}
                                        max={100}
                                    />
                                </div>
                                <div className="px-4 py-3" style={{ borderBottom: `1px solid ${brand.border}` }}>
                                    <EditPanelSlider
                                        label="Roughness"
                                        value={glossyRoughness}
                                        onChange={setGlossyRoughness}
                                        min={0}
                                        max={100}
                                    />
                                </div>
                            </>
                        )}

                        {shadingStyle === "xray" && (
                            <div className="px-4 py-3" style={{ borderBottom: `1px solid ${brand.border}` }}>
                                <EditPanelSlider
                                    label="X-Ray Opacity"
                                    value={xrayOpacity}
                                    onChange={setXrayOpacity}
                                    min={0}
                                    max={100}
                                />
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

// ── Mini-icon SVGs for each structure style ───────────────────────────────────

const STYLE_ICONS = {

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
    // ── Border style icons ──
    none:  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="16" cy="16" r="9" fill={c} opacity="0.3"/>
            <line x1="8" y1="8" x2="24" y2="24" stroke={c} strokeWidth="2" strokeLinecap="round" opacity="0.6"/>
        </svg>
    ),
    thin:  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="16" cy="16" r="9" fill={c} opacity="0.2" stroke={c} strokeWidth="1"/>
            <rect x="10" y="12" width="12" height="8" rx="2" fill={c} opacity="0.15" stroke={c} strokeWidth="1"/>
        </svg>
    ),
    thick:  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="16" cy="16" r="9" fill={c} opacity="0.2" stroke={c} strokeWidth="2.5"/>
            <rect x="10" y="12" width="12" height="8" rx="2" fill={c} opacity="0.15" stroke={c} strokeWidth="2.5"/>
        </svg>
    ),
    // ── Shading style icons ──
    flat:  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="6" y="8" width="20" height="16" rx="3" fill={c} opacity="0.35"/>
        </svg>
    ),
    toon:  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="16" cy="16" r="10" fill={c} opacity="0.15" stroke={c} strokeWidth="2"/>
            <path d="M11 16C11 13 13 10 16 10" stroke={c} strokeWidth="2" strokeLinecap="round" opacity="0.6"/>
            <circle cx="13" cy="13" r="2" fill={c} opacity="0.4"/>
        </svg>
    ),
    xray:  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="16" cy="16" r="10" fill={c} opacity="0.1" stroke={c} strokeWidth="1" strokeDasharray="2 2"/>
            <circle cx="14" cy="14" r="4" fill="none" stroke={c} strokeWidth="1" opacity="0.5"/>
            <circle cx="19" cy="18" r="3" fill="none" stroke={c} strokeWidth="1" opacity="0.4"/>
            <line x1="10" y1="22" x2="22" y2="10" stroke={c} strokeWidth="0.8" opacity="0.3"/>
        </svg>
    ),
    glossy:  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="16" cy="16" r="10" fill={c} opacity="0.3"/>
            <ellipse cx="13" cy="12" rx="4" ry="3" fill="white" opacity="0.6"/>
            <path d="M10 20C12 17 20 17 22 20" stroke={c} strokeWidth="1" opacity="0.3" fill="none"/>
        </svg>
    ),
    matte:  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="16" cy="16" r="10" fill={c} opacity="0.4"/>
            <circle cx="16" cy="16" r="10" fill="none" stroke={c} strokeWidth="1" opacity="0.2"/>
        </svg>
    ),
    ssao:  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="16" cy="16" r="10" fill={c} opacity="0.15"/>
            <circle cx="16" cy="16" r="7" fill={c} opacity="0.15"/>
            <circle cx="16" cy="16" r="4" fill={c} opacity="0.2"/>
            <path d="M10 22C12 18 20 18 22 22" stroke={c} strokeWidth="1.5" opacity="0.4" fill="none"/>
        </svg>
    ),
    bloom:  (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="16" cy="16" r="6" fill={c} opacity="0.6"/>
            <circle cx="16" cy="16" r="10" fill={c} opacity="0.15"/>
            <line x1="16" y1="3" x2="16" y2="7" stroke={c} strokeWidth="1.5" strokeLinecap="round" opacity="0.5"/>
            <line x1="16" y1="25" x2="16" y2="29" stroke={c} strokeWidth="1.5" strokeLinecap="round" opacity="0.5"/>
            <line x1="3" y1="16" x2="7" y2="16" stroke={c} strokeWidth="1.5" strokeLinecap="round" opacity="0.5"/>
            <line x1="25" y1="16" x2="29" y2="16" stroke={c} strokeWidth="1.5" strokeLinecap="round" opacity="0.5"/>
        </svg>
    ),
};

const STYLE_COLORS = {

    ribbon:           "#8B5CF6",
    tube:             "#EC4899",
    trace:            "#F97316",
    lines:            "#64748B",
    licorice:         "#10B981",
    "ball-stick":     "#06B6D4",
    spacefill:        "#EF4444",
    vdw:              "#6366F1",
    sas:              "#14B8A6",
    ses:              "#D946EF",
    "quick-surface":  "#F59E0B",
    "contact-surface":"#0EA5E9",
    // Border style colors
    none:             "#94A3B8",
    thin:             "#475569",
    thick:            "#1E293B",
    // Shading style colors
    flat:             "#60A5FA",
    toon:             "#A78BFA",
    xray:             "#94A3B8",
    glossy:           "#F472B6",
    matte:            "#78716C",
    ssao:             "#6366F1",
    bloom:            "#FBBF24",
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
                style={{ background: active ? `${accent}15` : "#f5f5f5" }}
            >
                {IconFn ? (
                    <div style={{ width: "70%", height: "70%" }}>
                        {IconFn(active ? accent : "#9ca3af")}
                    </div>
                ) : (
                    <div className="w-5 h-5 rounded-full" style={{ background: active ? accent : "#d1d5db" }} />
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
            <div className="w-full rounded overflow-hidden" style={{ height: 20 }}>
                <div className="w-full h-full rounded" style={{ background: swatch }} />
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

// ── Crown badge ───────────────────────────────────────────────────────────────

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
    "#3B82F6", "#8B5CF6", "#EC4899", "#EF4444", "#F97316", "#FBBF24", "#22C55E",
];

const BORDER_SWATCHES = [
    "#000000", "#374151", "#6B7280", "#FFFFFF", "#3B82F6", "#EF4444", "#22C55E",
];

const ColorSwatchRow = ({ activeColor, onSelect, palette }) => {
    const swatches = palette || OVERLAY_SWATCHES;
    return (
    <div className="flex items-center gap-2 flex-wrap">
        {swatches.map((c) => (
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
};

export default ProteinViewerModal;