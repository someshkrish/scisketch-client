/**
 * proteinStyleOptions.js
 *
 * The style choices the PDB builder offers (keys + labels). Dependency-free on purpose: the MCP server's protein tools validate against exactly
 * these keys (ProteinStyleOptionsParityTest reads this file), so a new style here must also be supported by molstarPipeline.js.
 */
// ── Structure style & colour-scheme lists ─────────────────────────────────────

export const STRUCTURE_STYLES = [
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

export const COLOR_STYLES = [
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

export const BORDER_STYLES = [
    { key: "none",  label: "None" },
    { key: "thin",  label: "Thin" },
    { key: "thick", label: "Thick" },
];

export const SHADING_STYLES = [
    { key: "flat",   label: "Flat" },
    { key: "toon",   label: "Toon" },
];
