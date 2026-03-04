import { useState, useEffect, useRef, useCallback } from "react";
import { X, Camera, RefreshCw, Search, Maximize2, Minimize2, ChevronDown, HelpCircle, Mouse, Move, ZoomIn } from "lucide-react";
import RangeSlider from "../../ui/RangeSlider";
import { brand, pdb as pdbColors } from "../../../theme/colors";
import { createPluginUI } from 'molstar/lib/mol-plugin-ui';
import { DefaultPluginUISpec } from 'molstar/lib/mol-plugin-ui/spec';
import { renderReact18 } from 'molstar/lib/mol-plugin-ui/react18';
import { PluginConfig } from 'molstar/lib/mol-plugin/config';
import { Asset } from 'molstar/lib/mol-util/assets';
import { Color } from 'molstar/lib/mol-util/color';
import 'molstar/lib/mol-plugin-ui/skin/light.scss';
import { CustomCartoonRepresentationProvider } from "../../../molstar/CustomCartoon";
import { StructureSelectionQueries as Q } from 'molstar/lib/mol-plugin-state/helpers/structure-selection-query';
import { MolScriptBuilder as MS } from 'molstar/lib/mol-script/language/builder';

// ── Constants for representation management ──────────────────────────────────
const REP_TAGS = {
    polymer: 'rep-polymer',
    ligand: 'rep-ligand',
    ion: 'rep-ion'
};
const ION_FIXED_COLOR = Color(0xC9CED6); // Light gray
const ION_SIZE_FACTOR = 0.18;           // Slightly larger ion spheres

// ── Structure style & colour-scheme lists ─────────────────────────────────────

const STRUCTURE_STYLES = [
    // Representations
    { key: "ribbon",            label: "Ribbon" },
    { key: "tube",              label: "Tube" },
    { key: "trace",             label: "Trace" },
    { key: "lines",             label: "Lines" },
    { key: "licorice",          label: "Licorice" },
    { key: "ball-stick",        label: "Ball & Stick" },
    
    // Surfaces
    { key: "vdw",               label: "Van Der Waals", description: "Atomic van der Waals surface (Spacefill)" },
    { key: "sas",               label: "SAS",           description: "Solvent Accessible Surface (probe center traced)" },
    { key: "ses",               label: "SES",           description: "Solvent Excluded Surface (true molecular boundary)" },
    { key: "quick-surface",     label: "Quick Surface", description: "Surface formed only where atoms directly touch the solvent probe." },
    { key: "contact-surface",   label: "Contact Surface", description: "Approximate surface using Gaussian density fields." },
];

const COLOR_STYLES = [
    { key: "uniform",         label: "Uniform" },
    { key: "sequence",        label: "Sequence" },
    { key: "secondary-str",   label: "Secondary str." },
    { key: "hydrophobicity",  label: "Hydrophobicity" },
    { key: "temperature",     label: "Temperature" },
    { key: "molecule",        label: "Molecule" },
    { key: "chain",           label: "Chain" },
    { key: "element",         label: "Element" },
    { key: "residue",         label: "Residue" },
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
];

// ── Raw Mol* representation + colour-theme maps ──────────────────────────────

/**
 * Map our style keys → raw Mol* representation type name.
 * These are passed to `addRepresentation({ type: ... })` via the raw PluginContext.
 */
const MOLSTAR_REP_MAP = {

    ribbon:           "custom-cartoon",      // custom cartoon with helix arrow support
    tube:             "putty",
    trace:            "backbone",
    lines:            "ball-and-stick",
    licorice:         "ball-and-stick",
    "ball-stick":     "ball-and-stick",
    vdw:              "spacefill",
    sas:              "molecular-surface",
    ses:              "molecular-surface",
    "quick-surface":  "gaussian-surface",
    "contact-surface":"molecular-surface",
};

/** Extra typeParams per style for differentiation */
const MOLSTAR_REP_PARAMS = {

    ribbon: {
        sizeFactor: 0.2,
        probeRadius: 0,
        radiusOffset: 0,
        // ── Arrow / sheet params ──────────────────────────────────
        arrowFactor: 1.5,          // size of the arrowhead (default 1.0 — increase to make visible)
        tubularHelices: false,     // false = flat ribbon helices WITH arrows; true = tube-style no arrows  
        helixProfile: 'ellipse',   // 'ellipse' | 'square' | 'trace' — ellipse gives smoothest join
        nucleotideProfile: 'auto',
        // ── Sheet/strand arrow sharpness ─────────────────────────
        strandProfile: 'symmetric', // 'symmetric' gives smooth taper into arrow
        // ── Smoothness of ribbon body ─────────────────────────────
        linearSegments: 12,        // more segments = smoother curve (default 8)
        radialSegments: 24,        // more segments = rounder cross-section
    },
    tube:             { probeRadius: 0, radiusOffset: 0, sizeTheme: { name: 'uniform', params: {} } },
    trace:            { probeRadius: 0, radiusOffset: 0 },
    lines:            { sizeFactor: 0.05, sizeAspectRatio: 1.0, probeRadius: 0, radiusOffset: 0, multipleBonds: "off", aromaticBonds: false },
    licorice:         { sizeFactor: 0.2, sizeAspectRatio: 1.0, adjustCylinderLength: true, probeRadius: 0, radiusOffset: 0, multipleBonds: "off", aromaticBonds: false },
    "ball-stick":     { sizeFactor: 0.3, sizeAspectRatio: 0.5, adjustCylinderLength: true, probeRadius: 0, radiusOffset: 0, multipleBonds: "off", aromaticBonds: false },
    vdw:              { sizeFactor: 1.75, sizeTheme: { name: 'uniform', params: {} }, probeRadius: 0, radiusOffset: 0 },
    sas:              { probeRadius: 0.0, radiusOffset: 1.4, sizeTheme: { name: 'physical', params: { scale: 2.5 } } },
    ses:              { probeRadius: 1.4, sizeTheme: { name: 'physical', params: { scale: 1.2 } } },
    "quick-surface":  { smoothness: 2, radiusOffset: 0.5, sizeTheme: { name: 'physical', params: { scale: 1.5 } }, resolution: 1.0 },
    "contact-surface":{ probeRadius: 1.4, sizeTheme: { name: 'physical', params: { scale: 1 } } },
};

/** Map our colour keys → Mol* colorTheme names */
const MOLSTAR_COLOR_MAP = {
    uniform:           "uniform",
    sequence:          "sequence-id",
    "secondary-str":   "secondary-structure",
    hydrophobicity:    "hydrophobicity",
    temperature:       "uncertainty",
    molecule:          "unit-index",
    chain:             "chain-id",
    element:           "element-symbol",
    residue:           "residue-name",
};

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

    const repType = MOLSTAR_REP_MAP[structKey] || "cartoon";
    const repParams = MOLSTAR_REP_PARAMS[structKey] || {};

    try {
        const polymerComponent = plugin._polymerComponent;
        if (!polymerComponent) {
            console.warn("[Mol*] No polymer component found to apply style");
            return;
        }

        const polymerRepRef = plugin._polymerRepRef;
        const state = plugin.state.data;
        const cell = polymerRepRef ? state.cells.get(polymerRepRef) : null;
        const params = cell?.transform?.params;

        const build = plugin.build();
            const { sizeTheme, ...typeParamsToApply } = repParams;

            const updateObj = {
                ...params,
                type: {
                    name: repType,
                    params: {
                        ...(params.type?.params || {}),
                        ...typeParamsToApply,
                        quality: 'high',
                    },
                },
            };

            if (sizeTheme) {
                updateObj.sizeTheme = sizeTheme;
            } else if (updateObj.sizeTheme && updateObj.sizeTheme.name !== 'uniform') {
                updateObj.sizeTheme = { name: 'uniform', params: {} };
            }

            build.to(polymerRepRef).update(updateObj);
            await build.commit();
    } catch (e) {
        console.error("[Mol*] applyStyle error:", e);
    }
}

async function applyColor(plugin, colorKey, overlayColor) {
    if (!plugin) return;

    try {
        const themeToUse = colorKey === "uniform" ? "uniform" : (MOLSTAR_COLOR_MAP[colorKey] || "sequence-id");
        const activeOverlay = colorKey === "uniform" ? overlayColor : null;
        const colorThemeName = activeOverlay ? "uniform" : themeToUse;
        
        let extraColorParams = {};
        if (overlayColor) {
            const hex = overlayColor.replace("#", "");
            const r = parseInt(hex.substring(0, 2), 16);
            const g = parseInt(hex.substring(2, 4), 16);
            const b = parseInt(hex.substring(4, 6), 16);
            extraColorParams = { value: Color.fromRgb(r, g, b) };
        } else if (THEME_PALETTES[colorKey]) {
            const colors = THEME_PALETTES[colorKey].map(hex => Color(parseInt(hex.replace("#", ""), 16)));
            if (["hydrophobicity", "temperature"].includes(colorKey)) {
                extraColorParams = { list: { kind: 'interpolate', colors } };
            } else if (colorKey === 'element') {
                extraColorParams = {
                    colorMap: {
                        'C': Color(parseInt("4CCFD9", 16)),
                        'O': Color(0xEF4444),
                        'N': Color(0x3B82F6),
                        'S': Color(0xF59E0B),
                        'P': Color(0xF97316),
                    }
                };
            } else {
                extraColorParams = {
                    palette: {
                        name: 'color-list',
                        params: { list: { kind: 'set', colors } }
                    }
                };
            }
        }

        const build = plugin.build();
        let hasUpdates = false;

        const polymerRepRef = plugin._polymerRepRef;
        if (polymerRepRef) {
            const state = plugin.state.data;
            const cell = state.cells.get(polymerRepRef);
            const params = cell?.transform?.params;
            if (params) {
                build.to(polymerRepRef).update({
                    ...params,
                    colorTheme: {
                        name: colorThemeName,
                        params: extraColorParams,
                    },
                });
                hasUpdates = true;
            }
        }

        if (hasUpdates) {
            await build.commit();
        }
    } catch (e) {
        console.error("[Mol*] applyColor error:", e);
    }
}

// ── Apply border (outline) via Mol* postprocessing ────────────────────────────

function applyBorder(plugin, borderKey) {
    if (!plugin?.canvas3d) return;
    try {
        const pp = plugin.canvas3d.props.postprocessing || {};
        let outlineSetting;
        if (borderKey === "none") {
            outlineSetting = { name: "off", params: {} };
        } else {
            outlineSetting = {
                name: "on",
                params: {
                    scale: borderKey === "thick" ? 3 : 1,
                    threshold: 0.33,
                    color: Color(0x000000),
                    includeTransparent: true,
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
        const enableDepthCue = !!opts.enableDepthShadow;
        const structureStyle = opts.structureStyle || 'ribbon';

        // ── Renderer & Viewport settings (Fog, SSAO, Shadow) ──
        if (plugin.canvas3d) {
            const renderer = plugin.canvas3d.props.renderer || {};
            const pp = plugin.canvas3d.props.postprocessing || {};
            
            // Simplified: depth cue depends only on the user toggle, no atom count restrictions
            const activeDepthCue = enableDepthCue;

            const lightProps = activeDepthCue ? {
                ambientIntensity: 0.53,
                lightIntensity: 0.70,
                lightColor: Color(0xFFFFFF),
            } : {
                ambientIntensity: 0.5,
                lightIntensity: 1.0,
                lightColor: Color(0xFFFFFF),
            };

            // Scale fog intensity based on representation type
            // Surfaces and ribbons need stronger fog to be visible
            const isSurfaceOrRibbon = ['sas', 'ses', 'quick-surface', 'contact-surface', 'ribbon', 'gaussian-surface'].includes(structureStyle);
            const fogIntensity = isSurfaceOrRibbon ? 42 : 25;

            plugin.canvas3d.setProps({
                renderer: { 
                    ...renderer, 
                    celSteps: isToon ? 3 : 0,
                    ...lightProps,
                },
                cameraFog: activeDepthCue ? {
                    name: "on",
                    params: { 
                        intensity: fogIntensity,
                    }
                } : { name: "off", params: {} },
                postprocessing: { 
                    ...pp, 
                    occlusion: activeDepthCue ? {
                        name: 'on',
                        params: {
                            samples: 24, // Optimized high-quality: always use 24 samples
                            multiScale: { name: 'off', params: {} },
                            radius: 2.0,
                            bias: 1.25,
                            blurKernelSize: 13,
                            blurDepthBias: 0.8,
                            resolutionScale: 1,
                            color: Color(0x000000),
                            transparentThreshold: 0.4
                        }
                    } : { name: 'off', params: {} },
                    shadow: { name: "off", params: {} },
                    bloom: { name: "off", params: {} }
                },
            });

            // Immediate update for fog/postprocessing
            plugin.canvas3d.commit(true);
        }

        // ── Per-representation settings ──
        const state = plugin.state.data;
        const cells = state.cells;
        if (!cells) return;

        const build = plugin.build();
        let hasUpdates = false;

        let materialOverride = { metalness: 0, roughness: 1, bumpiness: 0 };
        if (isGlossy) materialOverride = { metalness: opts.glossyMetalness ?? 0.8, roughness: opts.glossyRoughness ?? 0.15, bumpiness: 0 };

        const alpha = ((100 - (opts.transparency ?? 0)) / 100);

        cells.forEach((cell, ref) => {
            const transform = cell?.transform;
            if (!transform) return;

            const tid = transform.transformer?.id;

            // Apply shading to ALL structure representations (polymer + ligand + ion)
            if (tid?.includes("representation") || tid === "ms-plugin.structure-representation-3d") {
                const params = transform.params;
                if (params && params.type) {
                    const update = {
                        ...params,
                        type: {
                            ...params.type,
                            params: {
                                ...(params.type?.params || {}),
                                flatShaded: false,
                                celShaded: isToon,
                                xrayShaded: isXray ? "inverted" : false,
                                alpha: isXray ? (opts.xrayOpacity ?? 0.5) : alpha,
                                material: materialOverride,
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

async function enforceNonPolymerAppearance(plugin) {
    if (!plugin) return;
    const build = plugin.build();
    let hasUpdates = false;

    // Fixed ligand/non-standard color theme (Green C, Red O)
    const ligandColorTheme = { 
        name: 'element-symbol', 
        params: { 
            colorMap: { 
                'C': Color(0x22C55E), // Green
                'O': Color(0xEF4444)  // Red
            } 
        } 
    };

    // 1. Enforce Ligands -> ball-and-stick
    const ligRepRefs = plugin._ligandRepRefs || [];
    console.log("Ligand rep refs", ligRepRefs);
    ligRepRefs.forEach(ref => {
        const state = plugin.state.data;
        const cell = state.cells.get(ref);
        const params = cell?.transform?.params;
        if (params) {
            console.log("Ligand params", params);
            build.to(ref).update({
                ...params,
                type: {
                    name: 'ball-and-stick',
                    params: {
                        sizeFactor: 0.3,
                        sizeAspectRatio: 0.5,
                        multipleBonds: 'off',
                        aromaticBonds: false,
                        adjustCylinderLength: true,
                        colorMode: 'uniform'
                    },
                },
                colorTheme: ligandColorTheme,
            });
            hasUpdates = true;
        }
    });

    // 2. Enforce Ions -> spacefill
    const ionRepRefs = plugin._ionRepRefs || [];
    ionRepRefs.forEach(ref => {
        const state = plugin.state.data;
        const cell = state.cells.get(ref);
        const params = cell?.transform?.params;
        if (params) {
            build.to(ref).update({
                ...params,
                type: {
                    name: 'spacefill',
                    params: { sizeFactor: ION_SIZE_FACTOR },
                },
                colorTheme: { name: 'uniform', params: { value: ION_FIXED_COLOR } },
            });
            hasUpdates = true;
        }
    });

    if (hasUpdates) {
        await build.commit();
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

const ProteinViewerModal = ({ isOpen, onClose, onInsert, initialPdbId = "", initialFile = null }) => {
    const [pdbId, setPdbId]                   = useState(initialPdbId);
    const [isLoading, setIsLoading]           = useState(false);
    const [isApplyingStyle, setIsApplyingStyle] = useState(false);
    const [error, setError]                   = useState(null);
    const [structureInfo, setStructureInfo]    = useState(null);
    const [structureStyle, setStructureStyle]  = useState("ribbon");
    const [colorStyle, setColorStyle]          = useState("sequence");
    const [borderStyle, setBorderStyle]        = useState("none");
    const [shadingStyle, setShadingStyle]      = useState("flat");
    const [enableDepthShadow, setEnableDepthShadow] = useState(false);
    const [isExpanded, setIsExpanded]          = useState(false);
    const [showViewerTip, setShowViewerTip]    = useState(false);

    // ── Edit panel state ──────────────────────────────────────────────────────
    const EDIT_DEFAULTS = { overlayColor: null, transparency: 0, saturation: 100 };
    const [overlayColor, setOverlayColor]     = useState(EDIT_DEFAULTS.overlayColor);
    const [transparency, setTransparency]     = useState(EDIT_DEFAULTS.transparency);
    const [saturation, setSaturation]         = useState(EDIT_DEFAULTS.saturation);

    // ── Shading sub-controls ─────────────────────────────────────────────────
    const [glossyMetalness, setGlossyMetalness]  = useState(80);
    const [glossyRoughness, setGlossyRoughness]  = useState(15);
    const [xrayOpacity, setXrayOpacity]          = useState(50);

    const resetAllStyles = () => {
        setStructureStyle("ribbon");
        setColorStyle("sequence");
        setOverlayColor(EDIT_DEFAULTS.overlayColor);
        setTransparency(EDIT_DEFAULTS.transparency);
        setSaturation(EDIT_DEFAULTS.saturation);
        setBorderStyle("none");
        setShadingStyle("flat");
        setEnableDepthShadow(false);
        setGlossyMetalness(80); setGlossyRoughness(15);
        setXrayOpacity(50);
    };
    // Keep the old alias for the "Reset styles" button in the panel
    const resetEditStyles = resetAllStyles;

    const fileInputRef        = useRef(null);
    const initialPdbIdRef     = useRef(initialPdbId);
    const initialFileRef      = useRef(initialFile);
    const viewerWrapperRef    = useRef(null);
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
            // Clear state so it doesn't bleed into next open
            setPdbId("");
            setStructureInfo(null);
            setError(null);
        } else {
            // Sync latest prop values into refs so initViewer can read them fresh
            initialPdbIdRef.current = initialPdbId;
            initialFileRef.current  = initialFile;
            setPdbId(initialPdbId || "");
            // Always start with default styles for every new structure
            resetAllStyles();
        }
    }, [isOpen, initialPdbId, initialFile]);

    // ── Init after modal paint ────────────────────────────────────────────────
    useEffect(() => {
        if (!isOpen || initAttemptedRef.current) return;
        initAttemptedRef.current = true;
        requestAnimationFrame(() => requestAnimationFrame(() => initViewer()));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    // ── Main Effect Loop: Keep everything in sync ─────────────────────────────
    useEffect(() => {
        if (!structReadyRef.current || !instanceRef.current) return;
        

        const updateAll = async () => {
            setIsApplyingStyle(true);
            // Yield so React can paint the overlay before the blocking Mol* work
            await new Promise(r => setTimeout(r, 0));
            try {
                await applyStyle(instanceRef.current, structureStyle);
                await applyColor(instanceRef.current, colorStyle, overlayColor);
                applyBorder(instanceRef.current, borderStyle);
                await applyShading(instanceRef.current, shadingStyle, {
                    enableDepthShadow,
                    transparency,
                    atomCount: structureInfo?.atomCount,
                    structureStyle,
                    glossyMetalness: glossyMetalness / 100,
                    glossyRoughness: glossyRoughness / 100,
                    xrayOpacity: xrayOpacity / 100,
                });
                // Enforce ligands and ions after all other passes (last write wins)
                await enforceNonPolymerAppearance(instanceRef.current);
            } finally {
                setIsApplyingStyle(false);
            }
        };

        updateAll();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        structureStyle, colorStyle, overlayColor, borderStyle, shadingStyle,
        enableDepthShadow, transparency, glossyMetalness, glossyRoughness, xrayOpacity
    ]);

    // ── Helper: process trajectory and build representations ──────────────────
    const processTrajectory = async (plugin, trajectory) => {
        const model = await plugin.builders.structure.createModel(trajectory);

        let structure;
        structure = await plugin.builders.structure.createStructure(model, {
            name: 'assembly', params: { id: '1' }
        });

        // Initialize tracking refs on plugin
        plugin._polymerComponent = null;
        plugin._ligandComponents = [];
        plugin._ionComponent = null;
        
        plugin._polymerRepRef = null;
        plugin._ligandRepRefs = [];
        plugin._ionRepRefs = [];
        // Define base queries
        const polymerExpr = Q.standardPolymer?.expression || Q.polymer.expression;
        const ligExpr = Q.Ligand?.expression || Q.ligand?.expression;
        const nonStdExpr = Q.nonStandardPolymer?.expression || Q.modified?.expression;
        const branchedExpr = Q.branched?.expression;
        const ionExpr = Q.ion?.expression;

        // 1. Compute floating ligand exclusion zone (connectors)
        let filteredPolymerExpr = polymerExpr;
        const ligList = [ligExpr, nonStdExpr, branchedExpr].filter(Boolean);
        
        if (ligList.length > 0) {
            // Combine all ligand-like expressions
            const combinedLigands = ligList.length === 1 ? ligList[0] : MS.struct.combinator.merge(ligList);
            
            // Find all polymer residues within 2.0 Angstroms of the ligands
            const connectorResidues = MS.struct.modifier.includeSurroundings({
                0: combinedLigands,
                radius: 2.0,
                asWholeResidues: true
            });

            // Exclude these connector residues from the polymer
            filteredPolymerExpr = MS.struct.modifier.exceptBy({
                0: polymerExpr,
                by: connectorResidues
            });
        }

        // 2. Create the filtered polymer component
        const components = await plugin.builders.structure.tryCreateComponentFromExpression(
            structure,
            filteredPolymerExpr,
            'polymer',
            { label: 'Polymer' }
        );
        plugin._polymerComponent = components || null;
        
        // 3. Create independent ligand components
        const ligComponents = ligExpr 
            ? await plugin.builders.structure.tryCreateComponentFromExpression(structure, ligExpr, 'ligand', { label: 'Ligand' })
            : null;

        const nonStdComponents = nonStdExpr
            ? await plugin.builders.structure.tryCreateComponentFromExpression(structure, nonStdExpr, 'modified', { label: 'Modified' })
            : null;

        const branchedComponents = branchedExpr
            ? await plugin.builders.structure.tryCreateComponentFromExpression(structure, branchedExpr, 'branched', { label: 'Branched' })
            : null;

        const ionComponents = ionExpr
            ? await plugin.builders.structure.tryCreateComponentFromExpression(structure, ionExpr, 'ion', { label: 'Ion' })
            : null;

        console.log("ligands", ligComponents);
        console.log("nonStdComponents", nonStdComponents);
        console.log("branchedComponents", branchedComponents);
        console.log("ionComponents", ionComponents);

        plugin._ligandComponents = [ligComponents, nonStdComponents, branchedComponents].filter(Boolean);
        plugin._ionComponent = ionComponents || null;

        // Polymer → cartoon
        const hasCustomCartoon = !!plugin.representation.structure.registry.get('custom-cartoon');
        if (components) {
            const rep = await plugin.builders.structure.representation.addRepresentation(components, {
                type: hasCustomCartoon ? 'custom-cartoon' : 'cartoon',
                typeParams: { ...MOLSTAR_REP_PARAMS.ribbon },
                colorTheme: { name: 'sequence-id', params: {} },
            }, { tags: [REP_TAGS.polymer] });
            plugin._polymerRepRef = rep?.ref ?? null;
        }

        // Fixed ligand/non-standard color theme (Green C, Red O)
        const ligandColorTheme = { 
            name: 'element-symbol', 
            params: { 
                colorMap: { 
                    'C': Color(0x22C55E), // Green
                    'O': Color(0xEF4444)  // Red
                } 
            } 
        };


        // Ligands → ball-and-stick
        if (ligComponents) {
            const rep = await plugin.builders.structure.representation.addRepresentation(ligComponents, {
                type: 'ball-and-stick',
                typeParams: { 
                    sizeFactor: 0.3, 
                    sizeAspectRatio: 0.5,
                    multipleBonds: 'off',
                    aromaticBonds: false,
                    adjustCylinderLength: true,
                    includeParent: false,
                    visuals: ['element-sphere', 'intra-bond']
                },
                colorTheme: ligandColorTheme,
            }, { tags: [REP_TAGS.ligand] });
            if (rep) plugin._ligandRepRefs.push(rep.ref);
        }

        // Modified residues → ball-and-stick
        if (nonStdComponents) {
            const rep = await plugin.builders.structure.representation.addRepresentation(nonStdComponents, {
                type: 'ball-and-stick',
                typeParams: { 
                    sizeFactor: 0.25, 
                    sizeAspectRatio: 0.5,
                    multipleBonds: 'off',
                    aromaticBonds: false
                },
                colorTheme: ligandColorTheme,
            }, { tags: [REP_TAGS.ligand] });
            if (rep) plugin._ligandRepRefs.push(rep.ref);
        }

        // Branched → ball-and-stick
        if (branchedComponents) {
            const rep = await plugin.builders.structure.representation.addRepresentation(branchedComponents, {
                type: 'ball-and-stick',
                typeParams: { 
                    sizeFactor: 0.25, 
                    sizeAspectRatio: 0.5,
                    multipleBonds: 'off',
                    aromaticBonds: false
                },
                colorTheme: ligandColorTheme,
            }, { tags: [REP_TAGS.ligand] });
            if (rep) plugin._ligandRepRefs.push(rep.ref);
        }

        // Ions → spacefill
        if (ionComponents) {
            const rep = await plugin.builders.structure.representation.addRepresentation(ionComponents, {
                type: 'spacefill',
                typeParams: { sizeFactor: ION_SIZE_FACTOR },
                colorTheme: { name: 'uniform', params: { value: ION_FIXED_COLOR } },
            }, { tags: [REP_TAGS.ion] });
            if (rep) plugin._ionRepRefs.push(rep.ref);
        }

        // Final enforcement
        await enforceNonPolymerAppearance(plugin);
    };

    // ── Helper: load a PDB structure into the plugin ──────────────────────────
    const loadStructure = useCallback(async (plugin, id) => {
        const url = `https://files.rcsb.org/download/${id.toUpperCase()}.cif`;
        const data = await plugin.builders.data.download(
            { url: Asset.Url(url), isBinary: false },
            { state: { isGhost: true } }
        );
        const trajectory = await plugin.builders.structure.parseTrajectory(data, 'mmcif');
        await processTrajectory(plugin, trajectory);
    }, []);

    // ── Helper: load a custom file into the plugin ───────────────────────────
    const loadFromFile = useCallback(async (plugin, file) => {
        const isBinary = file.name.endsWith('.bcif');
        const format = file.name.endsWith('.cif') || file.name.endsWith('.bcif') ? 'mmcif' : 'pdb';

        // Read the file ourselves — Asset.File is unreliable in browser
        const fileContent = await (isBinary ? file.arrayBuffer() : file.text());

        const data = await plugin.builders.data.rawData(
            { data: fileContent, label: file.name },
            { state: { isGhost: true } }
        );
        const trajectory = await plugin.builders.structure.parseTrajectory(data, format);
        await processTrajectory(plugin, trajectory);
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
            
            // Disable interactivity behaviors: hover highlight, click-to-focus, and selection
            const disabledBehaviorNameParts = ['highlight-loci', 'focus-loci', 'select-loci', 'loci-label-provider'];
            spec.behaviors = spec.behaviors.filter(b => {
                const name = b?.transformer?.definition?.name || "";
                return !disabledBehaviorNameParts.some(part => name.includes(part));
            });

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
                [PluginConfig.Viewport.ShowOrientationWidget, false],
            ];

            const plugin = await createPluginUI({
                target: el,
                spec,
                render: renderReact18,
            });

            // Register custom representation
            plugin.representation.structure.registry.add(CustomCartoonRepresentationProvider);

            // Set white background and hide axes
            const renderer = plugin.canvas3d?.props?.renderer;
            if (renderer) {
                plugin.canvas3d.setProps({
                    renderer: { ...renderer, backgroundColor: Color(0xFFFFFF) },
                    camera: { helper: { axes: { name: 'off' } } },
                });
            }

            instanceRef.current = plugin;

            // Read from refs so we always get the latest prop values
            const idToLoad   = initialPdbIdRef.current || pdbId;
            const fileToLoad = initialFileRef.current;

            if (idToLoad) currentPdbRef.current = idToLoad.toUpperCase();

            let info;
            if (fileToLoad) {
                // Load from custom file passed via prop
                await loadFromFile(plugin, fileToLoad);
                await new Promise(r => setTimeout(r, 500));
                info = extractStructureInfo(plugin, fileToLoad.name);
                setStructureInfo(info);
                setPdbId(fileToLoad.name);
            } else if (idToLoad) {
                // Load from PDB ID
                await loadStructure(plugin, idToLoad);
                await new Promise(r => setTimeout(r, 500));
                info = extractStructureInfo(plugin, idToLoad);
                setStructureInfo(info);
            } else {
                // No structure to load — viewer stays blank
                setIsLoading(false);
                return;
            }
            
            // Apply hardcoded defaults rather than state — state updates from
            // resetAllStyles() are async and the useCallback closure can still
            // hold stale values at this point.
            const INIT_STYLE   = "ribbon";
            const INIT_COLOR   = "sequence";
            const INIT_BORDER  = "none";
            const INIT_SHADING = "flat";

            await applyStyle(plugin, INIT_STYLE);
            await applyColor(plugin, INIT_COLOR, null);
            applyBorder(plugin, INIT_BORDER);
            await applyShading(plugin, INIT_SHADING, {
                enableDepthShadow: false,
                transparency: 0,
                atomCount: info?.atomCount,
                structureStyle: INIT_STYLE,
                glossyMetalness: 0.8,
                glossyRoughness: 0.15,
                xrayOpacity: 0.5,
            });

            structReadyRef.current = true;
            setIsLoading(false);
        } catch (e) {
            console.error("[Mol*] Init failed:", e);
            setError("Failed to initialize Mol* viewer. Please refresh and try again.");
            setIsLoading(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pdbId, structureStyle, colorStyle, overlayColor, borderStyle, shadingStyle, enableDepthShadow, transparency, glossyMetalness, glossyRoughness, xrayOpacity]);

    // ── Load a different PDB ──────────────────────────────────────────────────
    const loadPdb = useCallback(async (id) => {
        const plugin = instanceRef.current;
        if (!plugin || !id) return;

        setIsLoading(true);
        setError(null);
        setStructureInfo(null);
        structReadyRef.current = false;
        // Clear prop refs so they don't interfere with future opens
        initialFileRef.current   = null;
        initialPdbIdRef.current  = "";

        try {
            // Clear existing data
            await plugin.clear();

            // Load new structure
            await loadStructure(plugin, id);

            currentPdbRef.current = id.toUpperCase();

            // Wait for hierarchy
            await new Promise(r => setTimeout(r, 500));

            const info = extractStructureInfo(plugin, id);
            setStructureInfo(info);

            // Apply current style, color, border, and shading
            await applyStyle(plugin, structureStyle, info.atomCount);
            await applyColor(plugin, colorStyle, overlayColor);
            applyBorder(plugin, borderStyle);
            await applyShading(plugin, shadingStyle, {
                enableDepthShadow, transparency,
                atomCount: info.atomCount,
                structureStyle,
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
    }, [structureStyle, colorStyle, overlayColor, transparency, borderStyle, shadingStyle, enableDepthShadow, glossyMetalness, glossyRoughness, xrayOpacity, loadStructure]);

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

            // Capture at high resolution (4x scale) for "high quality"
            const captureScale = 4;
            
            if (plugin?.helpers?.viewportScreenshot) {
                // transparent: true ensures background is ignored
                // High captureScale for "high quality"
                dataUrl = await plugin.helpers.viewportScreenshot.getImageDataUri({
                    transparent: true,
                    // Note: Mol* viewportScreenshot might not natively support 'scale' in this helper,
                    // but we can try to pass it if the underlying implementation supports it or
                    // handle resizing if needed.
                });
                
                // If scaled capture is available, use it
                if (plugin.canvas3d) {
                    const canvas = plugin.canvas3d.webgl?.gl?.canvas;
                    if (canvas && canvas.toDataURL) {
                        // For higher quality, we can try to resize or just use the high-scale output if Mol* supports it
                        // Standard viewportScreenshot usually captures at actual pixel size.
                    }
                }
            }

            if (!dataUrl && plugin?.canvas3d) {
                plugin.canvas3d.commit(true);
                const canvas = plugin.canvas3d.webgl?.gl?.canvas;
                if (canvas && canvas.toDataURL) {
                    dataUrl = canvas.toDataURL("image/png");
                }
            }

            if (!dataUrl) throw new Error("Could not capture snapshot");

            // Wrap PNG in SVG for vector-like container behavior
            const img = new Image();
            img.onload = () => {
                const width = img.width;
                const height = img.height;
                
                // High quality SVG wrapper
                const svgString = `
                    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
                        <image width="${width}" height="${height}" href="${dataUrl}" />
                    </svg>
                `.trim();
                
                const svgDataUrl = `data:image/svg+xml;base64,${btoa(svgString)}`;

                onInsert({
                    id:       `protein-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                    type:     "image",
                    url:      svgDataUrl,
                    x:        100 + Math.random() * 50,
                    y:        100 + Math.random() * 50,
                    width:    Math.min(width / captureScale,  400),
                    height:   Math.min(height / captureScale, 400),
                    rotation: 0,
                    isPdb:    true,
                    pdbId:    pdbId.toUpperCase(),
                });
            };
            img.src = dataUrl;
        } catch (e) {
            console.error("[Mol*] Snapshot error:", e);
            setError("Failed to capture high-quality SVG. Please try again.");
        }
    }, [pdbId, onInsert]);

    const toggleExpand = useCallback(() => {
        setIsExpanded(prev => !prev);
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
                    className="px-6 py-2.5 flex items-center justify-between shrink-0"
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
                                    className="pl-9 pr-3 h-8 border rounded-l-lg text-sm focus:outline-none w-48 uppercase"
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
                                className="px-3 h-8 border-y border-r rounded-r-lg disabled:opacity-50 transition-colors text-sm font-medium flex items-center justify-center min-w-[50px]"
                                style={{
                                    borderColor: brand.border,
                                    background: pdbColors.activeOptionBg,
                                    color: pdbColors.activeOption,
                                }}
                            >
                                {isLoading ? <RefreshCw size={14} className="smooth-spin" /> : "Load"}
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
                                {/* {structureInfo.chainCount > 0 && (
                                    <span>{structureInfo.chainCount} chain(s): {structureInfo.chains}</span>
                                )} */}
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
                                        description={s.description}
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
                                        description={s.description}
                                        active={structureStyle === s.key}
                                        onClick={() => setStructureStyle(s.key)}
                                    />
                                ))}
                            </div>
                        </StyleSection>

                        <StyleSection title="Color Style">
                            <div className="grid grid-cols-2 gap-1.5">
                                {COLOR_STYLES.map(c => (
                                    <div key={c.key}>
                                        <ColorOption
                                            colorKey={c.key}
                                            title={c.label}
                                            active={colorStyle === c.key}
                                            overlayColor={overlayColor}
                                            onClick={() => {
                                                setColorStyle(c.key);
                                                if (c.key !== "uniform") setOverlayColor(null);
                                            }}
                                        />
                                        {c.key === "uniform" && colorStyle === "uniform" && (
                                            <div className="col-span-2 mt-2 px-1">
                                                <div className="grid grid-cols-5 gap-1.5">
                                                    {OVERLAY_SWATCHES.map(hex => (
                                                        <button
                                                            key={hex}
                                                            onClick={() => setOverlayColor(hex)}
                                                            className="w-4 h-4 rounded-full cursor-pointer transition-all hover:scale-110"
                                                            style={{
                                                                background: hex,
                                                                boxShadow: overlayColor === hex ? `0 0 0 1.5px white, 0 0 0 3px ${hex}` : 'none'
                                                            }}
                                                        />
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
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

                        {/* Spacer so content doesn't hide behind floating depth shadow */}
                        <div style={{ height: 350}} />

                        {/* ── Depth Shadowing — fixed floating at bottom of left panel ── */}
                        <div
                            style={{
                                position: 'sticky',
                                bottom: 0,
                                left: 0,
                                right: 0,
                                zIndex: 5,
                                background: 'rgba(255,255,255,0.92)',
                                backdropFilter: 'blur(8px)',
                                WebkitBackdropFilter: 'blur(8px)',
                                borderTop: `1px solid ${brand.border}`,
                                padding: '10px 14px',
                            }}
                        >
                            <div className="flex items-center justify-between">
                                <div>
                                    <span className="text-xs font-semibold" style={{ color: brand.primary }}>Depth Shadowing</span>
                                    <p className="text-[10px] text-gray-500 leading-tight mt-0.5" style={{ maxWidth: 170 }}>
                                        Ambient occlusion shadows. May impact performance.
                                    </p>
                                </div>
                                <button
                                    onClick={() => setEnableDepthShadow(!enableDepthShadow)}
                                    className="relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none"
                                    style={{ backgroundColor: enableDepthShadow ? pdbColors.sliderFill : '#e5e7eb' }}
                                >
                                    <span
                                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${enableDepthShadow ? 'translate-x-5' : 'translate-x-0'}`}
                                    />
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Viewer area */}
                    <div
                        ref={viewerWrapperRef}
                        className="flex-1 bg-white min-w-0 overflow-hidden"
                        style={{
                            position: "relative",
                            filter: `saturate(${saturation / 100})`,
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
                            .msp-plugin .msp-highlight-toast-wrapper { display: none !important; }
                            .msp-plugin .msp-highlight-info { display: none !important; }
                            .msp-plugin .msp-log-entry { display: none !important; }
                            .msp-plugin .msp-layout-bottom .msp-log { display: none !important; }
                            .msp-plugin .msp-toast-container { display: none !important; }
                            .msp-task-state { display: none !important; }
                            .msp-plugin canvas { cursor: grab; }
                            .msp-plugin canvas:active { cursor: grabbing; }
                            @keyframes smooth-spin {
                                from { transform: rotate(0deg); }
                                to   { transform: rotate(360deg); }
                            }
                            .smooth-spin {
                                animation: smooth-spin 0.6s linear infinite;
                            }
                            @keyframes viewerTipIn {
                                from { opacity: 0; transform: translateY(6px) scale(0.95); }
                                to   { opacity: 1; transform: translateY(0) scale(1); }
                            }
                            .css-spinner {
                                width: 20px;
                                height: 20px;
                                border-radius: 50%;
                                border: 2.5px solid #e5e7eb;
                                border-top-color: var(--spinner-color, #6366f1);
                                animation: smooth-spin 0.6s linear infinite;
                                will-change: transform;
                            }
                        `}</style>

                        {isLoading && (
                            <div className="absolute inset-0 flex items-center justify-center bg-white/70 backdrop-blur-sm z-10">
                                <div className="bg-white p-4 rounded-xl shadow-lg flex items-center gap-3">
                                    <RefreshCw
                                        className="smooth-spin"
                                        size={24}
                                        style={{ color: pdbColors.spinnerColor }}
                                    />
                                    <span className="font-medium text-gray-700">
                                        Loading {pdbId.toUpperCase()}…
                                    </span>
                                </div>
                            </div>
                        )}

                        {isApplyingStyle && !isLoading && (
                            <div className="absolute inset-0 flex items-center justify-center bg-white/50 backdrop-blur-[2px] z-10 transition-opacity duration-200">
                                <div className="bg-white p-4 rounded-xl shadow-lg flex items-center gap-3">
                                    <div
                                        className="css-spinner"
                                        style={{ '--spinner-color': pdbColors.spinnerColor }}
                                    />
                                    <span className="font-medium text-gray-600 text-sm">
                                        Applying style…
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

                        {/* ── Floating Viewer Controls (BioRender-style) ── */}
                        <div style={{ position: 'absolute', bottom: 14, right: 14, zIndex: 20 }}>
                            {showViewerTip && (
                                <div
                                    style={{
                                        position: 'absolute',
                                        bottom: 44,
                                        right: 0,
                                        width: 240,
                                        background: brand.primary,
                                        borderRadius: 10,
                                        padding: '12px 14px',
                                        boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
                                        animation: 'viewerTipIn 0.18s ease-out',
                                    }}
                                >
                                    <div className="flex items-center justify-between mb-2">
                                        <span style={{ color: '#fff', fontSize: 12, fontWeight: 700, letterSpacing: 0.3 }}>Viewer Controls</span>
                                        <button
                                            onClick={() => setShowViewerTip(false)}
                                            style={{ color: 'rgba(255,255,255,0.6)', cursor: 'pointer', lineHeight: 0 }}
                                        >
                                            <X size={14} />
                                        </button>
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                            <Mouse size={14} style={{ color: brand.accent, flexShrink: 0 }} />
                                            <span style={{ color: 'rgba(255,255,255,0.85)', fontSize: 11, lineHeight: '1.3' }}>Click and drag to rotate the structure</span>
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                            <Move size={14} style={{ color: brand.accent, flexShrink: 0 }} />
                                            <span style={{ color: 'rgba(255,255,255,0.85)', fontSize: 11, lineHeight: '1.3' }}>Right-click and drag (or Space+drag) to pan</span>
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                            <ZoomIn size={14} style={{ color: brand.accent, flexShrink: 0 }} />
                                            <span style={{ color: 'rgba(255,255,255,0.85)', fontSize: 11, lineHeight: '1.3' }}>Scroll to zoom in/out</span>
                                        </div>
                                    </div>
                                </div>
                            )}
                            <button
                                onClick={() => setShowViewerTip(v => !v)}
                                style={{
                                    width: 32,
                                    height: 32,
                                    borderRadius: '50%',
                                    background: showViewerTip ? brand.accent : brand.primary,
                                    color: '#fff',
                                    border: 'none',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
                                    transition: 'background 0.2s ease, transform 0.15s ease',
                                }}
                                onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.1)'; }}
                                onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
                                title="Viewer Controls"
                            >
                                {showViewerTip ? <X size={16} /> : <HelpCircle size={16} />}
                            </button>
                        </div>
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
                            />
                        </div>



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
                    className="px-6 py-2.5 flex justify-between items-center shrink-0"
                    style={{ borderTop: `1px solid ${brand.border}` }}
                >
                    <div className="text-sm text-gray-500">
                        Please remember to cite your protein structure properly.
                    </div>
                    <div className="flex items-center gap-3">
                        <button
                            onClick={handleSnapshot}
                            disabled={isLoading || !structureInfo}
                            className="disabled:opacity-50 disabled:cursor-not-allowed text-white px-6 py-2 rounded-lg font-medium shadow-sm transition-all flex items-center gap-2"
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
    sas: (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="16" cy="16" r="11" fill={c} opacity="0.1" />
            <circle cx="16" cy="16" r="11" stroke={c} strokeWidth="1.2" strokeDasharray="3 2" opacity="0.4" />
            <path d="M12 16C12 13.8 13.8 12 16 12C18.2 12 20 13.8 20 16C20 18.2 18.2 20 16 20C13.8 20 12 18.2 12 16Z" fill={c} opacity="0.4" />
        </svg>
    ),
    ses: (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M16 8C12 8 10 12 10 16C10 20 12 24 16 24C20 24 22 20 22 16C22 12 20 8 16 8ZM16 10C18.5 10 20 12.5 20 16C20 19.5 18.5 22 16 22C13.5 22 12 19.5 12 16C12 12.5 13.5 10 16 10Z" fill={c} opacity="0.5" />
            <path d="M16 7C11.5 7 9 11.5 9 16C9 20.5 11.5 25 16 25C20.5 25 23 20.5 23 16C23 11.5 20.5 7 16 7Z" stroke={c} strokeWidth="1" opacity="0.3" />
        </svg>
    ),
    vdw: (c) => (
        <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="16" cy="16" r="11" fill={c} opacity="0.2" stroke={c} strokeWidth="1"/>
            <path d="M10 20C12 14 16 12 20 16" stroke={c} strokeWidth="1.5" strokeLinecap="round" fill="none"/>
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

};

// ── Master Theme Palettes (Synced with Screenshots) ───────────────────────────

const THEME_PALETTES = {
    sequence:          ["#F4D52B", "#9BD83A", "#43D16D", "#45C7E8", "#5A83F5", "#8B72EC", "#F39A3E", "#E9665D"],
    "secondary-str":   ["#FFFFFF", "#EDF3FF", "#BFD6FF", "#7AAAF4", "#4C7EDC"],
    hydrophobicity:    ["#2166AC", "#67A9CF", "#F7F7F7", "#EF8A62", "#B2182B"],
    temperature:       ["#2C7BE5", "#7FB3FF", "#F3F6FF", "#F6A6C9", "#E74C5B", "#FF3B30"],
    molecule:          ["#84B2FF", "#6FA0F6", "#5B90F0", "#4F84E7", "#6ACB66", "#F0A44A"],
    chain:             ["#3ED7E8", "#5CC8F2", "#74B8FF", "#8AAAF7", "#A095EE"],
    element:           ["#4CCFD9", "#EF4444", "#3B82F6", "#F59E0B", "#F97316"], 
    residue:           ["#FF3B30", "#FF9500", "#FFD60A", "#34C759", "#30B0C7", "#0A84FF", "#5E5CE6", "#BF5AF2", "#FF2D55", "#FFFFFF"],
};

const COLOR_SWATCHES = {
    uniform:           brand.accent,
    sequence:          `linear-gradient(90deg, ${THEME_PALETTES.sequence.join(", ")})`,
    "secondary-str":   `linear-gradient(90deg, ${THEME_PALETTES["secondary-str"].join(", ")})`,
    hydrophobicity:    `linear-gradient(90deg, ${THEME_PALETTES.hydrophobicity.join(", ")})`,
    temperature:       `linear-gradient(90deg, ${THEME_PALETTES.temperature.join(", ")})`,
    molecule:          `linear-gradient(90deg, ${THEME_PALETTES.molecule.join(", ")})`,
    chain:             `linear-gradient(90deg, ${THEME_PALETTES.chain.join(", ")})`,
    element:           `linear-gradient(90deg, ${THEME_PALETTES.element.join(", ")})`,
    residue:           `linear-gradient(90deg, ${THEME_PALETTES.residue.join(", ")})`,
};

const COLOR_ICONS = {};

// ── Sidebar helper components ─────────────────────────────────────────────────

const StyleSection = ({ title, children, defaultExpanded = true }) => {
    const [isExpanded, setIsExpanded] = useState(defaultExpanded);
    const contentRef = useRef(null);
    const [maxH, setMaxH] = useState(defaultExpanded ? 'none' : '0px');

    useEffect(() => {
        if (!contentRef.current) return;
        if (isExpanded) {
            // measure actual height, animate to it, then switch to 'none' so nested content can grow
            const h = contentRef.current.scrollHeight;
            setMaxH(`${h}px`);
            const timer = setTimeout(() => setMaxH('none'), 280);
            return () => clearTimeout(timer);
        } else {
            // collapse: first set explicit height so transition can animate from it
            const h = contentRef.current.scrollHeight;
            setMaxH(`${h}px`);
            // force reflow then animate to 0
            requestAnimationFrame(() => {
                requestAnimationFrame(() => setMaxH('0px'));
            });
        }
    }, [isExpanded]);

    return (
        <div className="border-b" style={{ borderColor: brand.border }}>
            <button
                onClick={() => setIsExpanded(!isExpanded)}
                className="w-full px-3 py-2.5 flex items-center justify-between hover:bg-gray-50 transition-colors group cursor-pointer"
            >
                <h3
                    className="text-[11px] font-bold uppercase tracking-wider"
                    style={{ color: pdbColors.sectionTitle, opacity: 0.7 }}
                >
                    {title}
                </h3>
                <ChevronDown
                    size={14}
                    className="text-gray-400 group-hover:text-gray-600"
                    style={{
                        transition: 'transform 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                        transform: isExpanded ? 'rotate(0deg)' : 'rotate(-90deg)',
                    }}
                />
            </button>
            <div
                ref={contentRef}
                style={{
                    maxHeight: maxH,
                    overflow: maxH === 'none' ? 'visible' : 'hidden',
                    opacity: isExpanded ? 1 : 0,
                    transition: 'max-height 0.25s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.2s ease',
                }}
            >
                <div className="px-3 pb-3">
                    {children}
                </div>
            </div>
        </div>
    );
};

const StyleOption = ({ styleKey, title, description, active, onClick }) => {
    const accent = STYLE_COLORS[styleKey] || "#6b7280";
    const IconFn = STYLE_ICONS[styleKey];
    return (
        <button
            onClick={onClick}
            title={description || title}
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

const ColorOption = ({ colorKey, title, active, onClick, overlayColor }) => {
    let swatch = COLOR_SWATCHES[colorKey] || "#d1d5db";
    if (colorKey === "uniform" && overlayColor) {
        swatch = overlayColor;
    }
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


// ── Edit panel slider ─────────────────────────────────────────────────────────

const EditPanelSlider = ({ label, value, onChange, min = 0, max = 100, badge = false }) => {
    const pct = ((value - min) / (max - min)) * 100;
    return (
        <div>
            <div className="flex items-center gap-1.5 mb-2">
                <span className="text-xs font-semibold" style={{ color: "#374151" }}>{label}</span>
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
                <RangeSlider
                    value={value}
                    onChange={onChange}
                    min={min}
                    max={max}
                    className="flex-1"
                />
            </div>
        </div>
    );
};

// ── Colour swatch row ─────────────────────────────────────────────────────────

const OVERLAY_SWATCHES = [
    "#60A5FA", "#A78BFA", "#F472B6", "#FB7185", "#FB923C",
    "#FCD34D", "#4ADE80", "#22D3EE", "#C4B5FD", "#94A3B8"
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
    </div>
    );
};

export default ProteinViewerModal;
