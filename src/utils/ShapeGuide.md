# Adding a New Object / Shape / Line Type

Every drawable thing in SciSketch is a **scene-graph node** (`{ type, transform, properties }`) rendered by
**several independent renderers**. Forgetting one gives the classic bugs: object missing from the slide
thumbnail, wrong in export, no edit panel, unnamed in Layers. Follow the checklist for the kind of thing
you are adding, then run the verification recipe at the bottom.

> Renderers that read a node's `type`: **Java KonvaTranslator** (feeds every server-side render and export, see "Server-side drawing" below) · **Konva canvas** (`KonvaShapeRenderer`, also used by the headless
> `/export-renderer` page) · **SVG thumbnail** (`SVGShapeRenderer`) · **PPTX export** (`konva-to-pptx-editable.js`,
> keyed on the *Konva class*, not our type) · **edit panel** (`editPanelRegistry`) · **Layers panel** (`nameForNode`).

## 0. Pick the category

| You are adding… | Category | Go to |
| :--- | :--- | :--- |
| A closed outline defined by parameters (polygon, star, flowchart box, bio shape…) | **A. Geometric shape** | §A |
| A stroke defined by `points` (line, arrow, connector, brush stroke) or a new line style / arrowhead | **B. Line-like** | §B |
| Arbitrary vector geometry (pen tool, imported SVG) | **C. Path** | §C — usually *nothing to register*, emit a `path` node |
| A raster / embedded asset | **D. Image** | §D |
| A new *tool* that creates objects over a drag/stroke | **E. Creation tool** | §E |

## A. Geometric shape (e.g. `star`, `heart`, `bioCell`)

1. **Palette entry** — `src/data/shapesAndLines.jsx` → add to `SHAPES_DATA` (or `LINES_DATA`):
   `{ id, name, category?, preview: P(<svg…/>), config: { type: 'myShape', width, height, fill: F, stroke: S, strokeWidth: 2, …defaults } }`.
   Put **every** default the renderer reads into `config` (e.g. `sides` for polygons — see gotchas).
2. **Canvas (Konva)** — `src/utils/ShapeUtils.jsx` → `KonvaShapeRenderer.render` switch: add `case 'myShape'`.
   Spread `commonProps` onto the root node. Prefer an existing Konva primitive (`Path`, `RegularPolygon`, `Star`, …)
   so PPTX export works with no extra code.
3. **Geometry (drives thumbnail, Convert-to-path, boolean ops)** — `src/utils/PathGeometry.js`:
   add a `case 'myShape'` to `shapeToPathDescriptors` returning `[{ d, closed, ...style(shape) }]` **and** add the
   type to `CONVERTIBLE_SHAPE_TYPES`. The formulas/origin **must mirror the Konva case exactly**.
   The slide thumbnail picks this up automatically (`renderGeometricShapeSVG` in `svgLineShapes.jsx`).
4. **Edit panel** — `src/features/editPanel/components/editPanelRegistry.js`: map `myShape: ShapeEditPanel`
   (or the line/text/image panel if it fits one).
5. **Layer name** *(optional)* — `DEFAULT_NODE_NAMES` in `src/utils/SceneGraphUtils.js`. Without an entry the
   type name is capitalised (`myShape` → `MyShape`); add one for a friendlier name.
6. **PPTX export** — only if step 2 used a Konva primitive **not** already handled in
   `src/features/export/components/konva-to-pptx-editable.js` (it branches on Konva class: Text, Rect, Circle,
   Image, Path, Shape, RegularPolygon, Star, Wedge, Arc, Arrow). Otherwise nothing to do.
7. **Gradients/effects** work through `commonProps`/`GradientUtils` — no per-shape code. (The thumbnail shows
   gradient fills as the first stop colour.)

## B. Line-like (line / polyline / connector / arrow / brush)

- **New line style (`lineType`)**: add the geometry in **both** `KonvaLineComponent` (`ShapeUtils.jsx`) **and**
  `renderPointsLineSVG` (`src/utils/svgLineShapes.jsx`). Keep them in sync.
- **New arrowhead**: add to **both** `renderEndpoint` (`ShapeUtils.jsx`) and `endpointSVG` (`svgLineShapes.jsx`);
  expose it in the edit panel's endpoint picker.
- **New brush**: pencil styles live in the `pencil` case (Konva) / `renderPencilSVG`; icon-stamp brushes use
  `pattern-line` (`computePatternStamps` is shared, so spacing/angle cannot drift).
- **New palette line**: `LINES_DATA` entry whose `config` is `{ type: 'line'|'arrow', points: [...], lineType, arrowStart, arrowEnd, dash? }`.
- New *type* of line node (not just a style): treat like §A (palette, Konva case, SVG case in `SVGShapeRenderer`,
  edit panel registry → `LineEditPanel`).

## C. Path (pen tool, imported SVG icons)

Emit `{ type: 'path', pathData, fill, stroke, strokeWidth, closed, segments? }` — rendered by the Konva `Path`
case and `renderPathSVG`. Nothing to register. Multi-path SVGs become a `group` of `path` children
(`buildSvgImportShape` in `IconsTemplatesPanel.jsx`).

## D. Image-like

Konva: `KonvaImageComponent`; thumbnail: `image`/`img` case in `SVGShapeRenderer`; edit panel: `ImageEditPanel`.
A Konva `Image` paints `fill` *behind* the bitmap — only an explicit `shape.fill` is forwarded (see the component).

## E. Creation tool (anything that builds nodes from a gesture)

- Commit with `pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph, historyLabel })`.
- Continuous gestures that don't re-render the canvas per tick must use `{ deferRender: true }` — that also feeds
  the **live thumbnail side channel** (`features/sketch/store/liveSceneGraph.js`); the next normal commit clears it.
  (Brush/pen *in-progress* strokes and live text typing are **not** published yet — see TODO below.)
- Any user-facing label goes through i18n (`CLAUDE.md` convention 7) — palette `name`s in `shapesAndLines.jsx`
  are currently literal English; do not copy that for new UI chrome.

## Gotchas (all bit us before)

- **Fill is tri-state**: `string` paints · `null` = deliberately no fill · `undefined` falls back to
  `shapes.fallbackFill` (`#000`). Open pen paths must use `null`.
- **Origin conventions differ**: most shapes draw about their centre; `rect`/`image` about their top-left.
  Mirror whatever the Konva case does.
- **Line nodes** are drawn by Konva centred at `x − mid` (group offset applied to already-centred points).
  `renderPointsLineSVG` reproduces this deliberately so thumbnail == canvas; if that quirk is ever fixed in
  `KonvaLineComponent`, change the final `translate` there too.
- **Hexagon/pentagon/triangle** in Konva read `shape.sides` (default 3) — palette `config` must set it.
- Konva `pencil` ignores `shape.tension` (hard-coded 0.4); the SVG mirror does the same.
- The thumbnail renders from *committed* state; drag-move is deferred (BF6) and published via the side channel.

## Verification recipe (≈2 minutes, no login needed)

1. `npx eslint <touched files>`; optionally `npx webpack --mode production --output-path /tmp/x`.
2. Open `http://localhost:3000/illustration` (anonymous editor). In the console inject a node into the draft and reload:
   ```js
   const k='scisketch:anonDraft:illustration', d=JSON.parse(localStorage.getItem(k));
   const sg=d.state.layers[0].sceneGraph, root=sg.nodes[sg.root];
   sg.nodes.t1={id:'t1',type:'myShape',parent:sg.root,children:[],
     transform:{x:200,y:200,rotation:0,scaleX:1,scaleY:1,skewX:0,skewY:0},
     properties:{/* same fields as the palette config */ opacity:1,visible:true,draggable:true,locked:false},metadata:{}};
   root.children.push('t1'); localStorage.setItem(k,JSON.stringify(d)); location.reload();
   ```
3. Compare the **canvas** and the **right-hand slide thumbnail**: same position, size, fill, stroke, rotation.
   Numeric check: read the thumbnail `<svg viewBox="0 0 960 672">` children's `getBoundingClientRect()` and map back to canvas units.
4. Select it: edit panel opens, Layers row has a sensible name, Export → PPTX/PNG looks right.

## PR checklist (copy into the description)

- [ ] Palette entry (`shapesAndLines.jsx`) with complete defaults
- [ ] Konva case (`KonvaShapeRenderer`) — or `KonvaLineComponent`/`renderEndpoint` for lines
- [ ] Geometry in `shapeToPathDescriptors` + `CONVERTIBLE_SHAPE_TYPES` (shapes) / SVG mirror in `svgLineShapes.jsx` (lines)
- [ ] `editPanelRegistry` mapping
- [ ] Layer name (optional) · PPTX branch (only for a new Konva primitive)
- [ ] Verified canvas vs thumbnail vs export; docs updated if the pipeline changed

## TODO (known gaps)

- Live thumbnail sync for in-progress brush/pen strokes and text typing.
- Thumbnail gradients are flat; `sprite` and symbol-instance thumbnails untested.

## Server-side drawing (the Java translator)

Every server-side picture (MCP renders and lint, exports, thumbnails) is drawn from Konva JSON made by `scisketch-server/src/main/java/com/scisketch/render/export/konva/` (DOCUMENTATION.md §17). When you add or change how a type is drawn in `KonvaShapeRenderer`:

1. Port it to `ShapeTranslator` (a `case` in `render`), or `Diagrams` for compound shapes, `Lines` for line-likes. Keep it a line-by-line transcription of the JSX (including `||` / `??` quirks: use the `Js` helpers).
2. Anything the editor does at runtime that JSON cannot hold (filters, `cache()`, sizes taken from measured text or a loaded picture) is marked on the node (`leanFilters`, `leanCache`, `leanFitText`, `leanFit`) and applied in `scisketch-client/src/lean/leanRenderer.js`.
3. Add a node of the new type (with its property variants) to `scisketch-platform/tools/lean/make_synthetic.py`, then run `tools/lean/run_parity.sh synth`: pixels, lint measurement and PPTX XML must match the editor.
4. Add a case to `KonvaTranslatorTest`.

