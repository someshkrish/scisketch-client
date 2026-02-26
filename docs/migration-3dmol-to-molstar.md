# Migration: 3Dmol.js → PDBe-Molstar (Mol*)

> **Date:** Feb 26, 2026  
> **Component:** `ProteinViewerModal.jsx`  
> **Previous Library:** `3dmol` (npm)  
> **New Library:** `pdbe-molstar` (CDN) — wraps the Mol* engine

---

## Why Migrate?

Mol* provides significantly better rendering quality, modern GPU-accelerated graphics, and a richer feature set than 3Dmol.js (density maps, superposition, validation reports, etc.). PDBe-Molstar is the official EMBL-EBI wrapper around Mol* with a simplified high-level API.

## Why PDBe-Molstar Instead of Raw Mol*?

Direct `npm install molstar` + Vite integration fails due to **ESM/CJS interop errors** in Mol*'s transitive dependencies (`style-to-js`, `mutative`). These modules lack proper ESM default exports, causing `SyntaxError` at runtime.

PDBe-Molstar is loaded via CDN `<script>` tags (same pattern 3Dmol used), completely bypassing Vite's module system.

---

## Changes Made

### 1. Dependencies

```diff
# package.json
- "3dmol": "^2.x"
+ "molstar": "^4.x"    # kept for potential future direct usage
```

### 2. Vite Config

```diff
# vite.config.js
  export default defineConfig({
    plugins: [react(), tailwindcss()],
+   optimizeDeps: {
+     exclude: ['molstar'],
+     include: ['style-to-js > style-to-object'],
+   },
  })
```

### 3. Library Loading

**Before (3Dmol):** Dynamic `<script>` tag → `window.$3Dmol`

```js
const s = document.createElement("script");
s.src = "https://3dmol.csb.pitt.edu/build/3Dmol-min.js";
// → window.$3Dmol.createViewer(el, { backgroundColor: "white" })
```

**After (PDBe-Molstar):** Dynamic `<script>` + `<link>` → `window.PDBeMolstarPlugin`

```js
// CSS
const link = document.createElement("link");
link.href = "https://cdn.jsdelivr.net/npm/pdbe-molstar@3.3.0/build/pdbe-molstar-light.css";

// JS
const s = document.createElement("script");
s.src = "https://cdn.jsdelivr.net/npm/pdbe-molstar@3.3.0/build/pdbe-molstar-plugin.js";
// → new window.PDBeMolstarPlugin()
```

### 4. Viewer Initialization

**Before:**
```js
const viewer = $3Dmol.createViewer(el, { backgroundColor: "white", antialias: true });
```

**After:**
```js
const instance = new PDBeMolstarPlugin();
instance.render(el, {
    moleculeId: "1crn",
    bgColor: "white",
    hideControls: true,
    hideCanvasControls: ["expand", "controlToggle", "controlInfo", "selection", "animation", "trajectory"],
    visualStyle: "cartoon",
    lighting: "glossy",
});
```

### 5. Structure Loading

**Before:**
```js
const res = await fetch(`https://files.rcsb.org/download/${id}.pdb`);
const pdbData = await res.text();
viewer.removeAllModels();
viewer.addModel(pdbData, "pdb");
viewer.zoomTo();
viewer.render();
```

**After:**
```js
await instance.visual.update({
    moleculeId: id.toLowerCase(),
    visualStyle: structureStyle,
}, true); // true = full reload
```

### 6. Style Application

**Before (13 styles):**
```js
switch (structKey) {
    case "cartoon": viewer.setStyle({}, { cartoon: { color: cc, opacity } }); break;
    case "ribbon":  viewer.setStyle({}, { cartoon: { style: "ribbon", ... } }); break;
    case "stick":   viewer.setStyle({}, { stick: { ... } }); break;
    // ... 10 more cases
}
viewer.render();
```

**After (8 styles):**
```js
instance.visual.update({ visualStyle: structureStyle }, true);
// visualStyle: 'cartoon' | 'ball-and-stick' | 'spacefill' | 'putty' |
//              'gaussian-surface' | 'molecular-surface' | 'point' | 'ellipsoid'
```

### 7. Color Application

**Before:**
```js
const cc = buildCartoonColor(colorKey); // { spectrum: "spectrum", chain: "chain", ... }
viewer.setStyle({}, { cartoon: { color: cc } });
```

**After (overlay only):**
```js
instance.visual.select({
    data: [{ color: '#ff0000' }],
});
// or reset:
instance.visual.reset({ theme: true });
```

### 8. Screenshot Capture

**Before:**
```js
const dataUrl = viewer.pngURI();
```

**After:**
```js
const plugin = instance.plugin;
const dataUrl = await plugin.helpers.viewportScreenshot.getImageDataUri({ transparent: false });
// Fallback: plugin.canvas3d.webgl.gl.canvas.toDataURL("image/png")
```

---

## Style Mapping (Phase 2 — Raw Mol* State Tree API)

Since PDBe-Molstar's `visual.update({ visualStyle })` is too limited, all style and color switching is done by directly manipulating the Mol* state tree:

```js
// In applyStyle / applyColor:
const state = plugin.state.data;
const build = plugin.build();

state.cells.forEach((cell, ref) => {
    if (cell.transform.transformer.id.includes("representation")) {
        build.to(ref).update({
            ...cell.transform.params,
            type: { name: repType, params: repParams },       // <-- style
            colorTheme: { name: colorThemeName, params: {} },  // <-- color
        });
    }
});

await build.commit();
```

### Representation Types

| Our Style Key | Mol* `type.name` | Description |
|---|---|---|
| cartoon | `cartoon` | Secondary structure ribbons |
| ribbon | `cartoon` + sizeFactor | Wider cartoon |
| tube | `putty` | Tube-like backbone |
| trace | `backbone` | Cα backbone trace |
| lines | `line` | Wireframe bonds |
| licorice | `ball-and-stick` + smaller radii | Stick-only |
| ball-stick | `ball-and-stick` | Atoms + bonds |
| spacefill | `spacefill` | Van der Waals spheres |
| vdw | `molecular-surface` | Molecular surface |
| sas | `molecular-surface` + probe | Solvent accessible |
| ses | `molecular-surface` + probe | Solvent excluded |
| quick-surface | `gaussian-surface` | Smooth envelope |
| contact-surface | `molecular-surface` | Contact surface |

### Color Themes

| Our Color Key | Mol* `colorTheme.name` | Description |
|---|---|---|
| spectrum | `sequence-id` | Rainbow N→C terminus |
| chain | `chain-id` | Color by chain |
| element | `element-symbol` | CPK element colors |
| uniform | `uniform` | Single color |
| b-factor | `uncertainty` | Blue→red by B-factor |
| residue | `residue-name` | Color by amino acid |

---

## Known Limitations

1. **CDN dependency** — requires internet to load pdbe-molstar scripts
2. **No stacked representations** — state tree update replaces existing type, doesn't add
3. **No measurement tools** — distances/angles not exposed
4. **No session save/restore** — viewer state not serialized
5. **Minor console warnings** — PDBe logs "Invalid options" for some update calls (harmless)
