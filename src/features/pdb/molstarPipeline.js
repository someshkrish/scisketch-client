/**
 * molstarPipeline.js
 *
 * The Mol* side of the PDB builder: how a structure is split into polymer / ligand / ion components, and how the style, colour, border and
 * shading choices are applied to the plugin. Shared by the in-app viewer (ProteinViewerModal) and the headless renderer page
 * (ProteinRendererPage, used by the MCP protein tools), so a protein looks identical wherever it is drawn. Moved verbatim out of the modal.
 */
import { Color } from 'molstar/lib/mol-util/color';
import { StructureSelectionQueries as Q } from 'molstar/lib/mol-plugin-state/helpers/structure-selection-query';
import { MolScriptBuilder as MS } from 'molstar/lib/mol-script/language/builder';

// ── Constants for representation management ──────────────────────────────────
export const REP_TAGS = {
    polymer: 'rep-polymer',
    ligand: 'rep-ligand',
    ion: 'rep-ion'
};
export const ION_FIXED_COLOR = Color(0xC9CED6); // Light gray
export const ION_SIZE_FACTOR = 0.18;           // Slightly larger ion spheres


// ── Raw Mol* representation + colour-theme maps ──────────────────────────────

/**
 * Map our style keys → raw Mol* representation type name.
 * These are passed to `addRepresentation({ type: ... })` via the raw PluginContext.
 */
export const MOLSTAR_REP_MAP = {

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
export const MOLSTAR_REP_PARAMS = {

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
export const MOLSTAR_COLOR_MAP = {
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

export async function applyStyle(plugin, structKey) {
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

export async function applyColor(plugin, colorKey, overlayColor) {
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

export function applyBorder(plugin, borderKey) {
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

export async function applyShading(plugin, shadingKey, opts = {}) {
    if (!plugin) return;
    try {
        const isToon = shadingKey === "toon";
        const enableDepthCue = !!opts.enableDepthShadow;
        const structureStyle = opts.structureStyle || 'ribbon';

        // ── Renderer & Viewport settings (Fog, SSAO, Shadow) ──
        if (plugin.canvas3d) {
            const renderer = plugin.canvas3d.props.renderer || {};
            const pp = plugin.canvas3d.props.postprocessing || {};

            const lightProps = enableDepthCue ? {
                ambientIntensity: 0.53,
                lightIntensity: 0.70,
                lightColor: Color(0xFFFFFF),
            } : {
                ambientIntensity: 0.5,
                lightIntensity: 1.0,
                lightColor: Color(0xFFFFFF),
            };

            // Surfaces and ribbons need stronger fog to be visible
            const isSurfaceOrRibbon = ['sas', 'ses', 'quick-surface', 'contact-surface', 'ribbon', 'gaussian-surface'].includes(structureStyle);
            const fogIntensity = isSurfaceOrRibbon ? 42 : 25;

            plugin.canvas3d.setProps({
                renderer: { 
                    ...renderer, 
                    celSteps: isToon ? 3 : 0,
                    ...lightProps,
                },
                cameraFog: enableDepthCue ? {
                    name: "on",
                    params: { intensity: fogIntensity }
                } : { name: "off", params: {} },
                postprocessing: { 
                    ...pp, 
                    occlusion: enableDepthCue ? {
                        name: 'on',
                        params: {
                            samples: 24,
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

            plugin.canvas3d.commit(true);
        }

        // ── Per-representation settings ──
        const state = plugin.state.data;
        const cells = state.cells;
        if (!cells) return;

        const build = plugin.build();
        let hasUpdates = false;
        const materialOverride = { metalness: 0, roughness: 1, bumpiness: 0 };

        cells.forEach((cell, ref) => {
            const transform = cell?.transform;
            if (!transform) return;

            const tid = transform.transformer?.id;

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
                                xrayShaded: false,
                                alpha: 1,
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

export async function enforceNonPolymerAppearance(plugin) {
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

export function extractStructureInfo(plugin, id) {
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


// ── Master Theme Palettes (Synced with Screenshots) ───────────────────────────

export const THEME_PALETTES = {
    sequence:          ["#F4D52B", "#9BD83A", "#43D16D", "#45C7E8", "#5A83F5", "#8B72EC", "#F39A3E", "#E9665D"],
    "secondary-str":   ["#FFFFFF", "#EDF3FF", "#BFD6FF", "#7AAAF4", "#4C7EDC"],
    hydrophobicity:    ["#2166AC", "#67A9CF", "#F7F7F7", "#EF8A62", "#B2182B"],
    temperature:       ["#2C7BE5", "#7FB3FF", "#F3F6FF", "#F6A6C9", "#E74C5B", "#FF3B30"],
    molecule:          ["#84B2FF", "#6FA0F6", "#5B90F0", "#4F84E7", "#6ACB66", "#F0A44A"],
    chain:             ["#3ED7E8", "#5CC8F2", "#74B8FF", "#8AAAF7", "#A095EE"],
    element:           ["#4CCFD9", "#EF4444", "#3B82F6", "#F59E0B", "#F97316"], 
    residue:           ["#FF3B30", "#FF9500", "#FFD60A", "#34C759", "#30B0C7", "#0A84FF", "#5E5CE6", "#BF5AF2", "#FF2D55", "#FFFFFF"],
};


// ── Helper: process trajectory and build representations ──────────────────
export async function processTrajectory(plugin, trajectory) {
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
}

