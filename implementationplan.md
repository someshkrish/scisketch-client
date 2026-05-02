## Goal

Make dropped content blocks inside poster sections/titles look like the provided references while staying within the current SciSketch visual theme.

## Scope

1. Empty content blocks should render dashed placeholder boundaries inside the section content area, aligned to the section's content margin.
2. Once a text block has actual text, or an image block has an image URL, the dashed placeholder boundary should disappear.
3. Header, body text, and caption should all render through the same text-block component, with subtype-specific defaults.
4. Keep the current nested layout / resize-handle model; only change rendering, defaults, and lightweight text entry.

## Implementation Steps

### 1. Centralize text flavors in `TextNode`

Update `src/nodes/TextNode.jsx` so it can render:
- `header`
- `text`
- `caption`

Add subtype-aware defaults for:
- font family
- font size
- text color
- font weight
- line height
- horizontal align
- vertical align
- fill/background

Also add empty-state rendering:
- dashed boundary when block is empty
- placeholder copy:
  - `Double click to add text` for body/caption
  - header keeps actual text by default

### 2. Use `TextNode` for caption visuals too

Update `src/nodes/ImageNode.tsx` so the caption area is rendered through `TextNode` instead of raw Konva `Text`.

Behavior:
- empty image block: dashed placeholder boundary + centered `Add image`
- image present: no dashed placeholder boundary
- empty caption: dashed placeholder-style text block below image
- caption top spacing: `contentMargin / 2`

### 3. Set default subtype properties in the reducer

Update `src/components/poster/posterReducer.js` so newly created:
- `header`
- `text`
- `caption`

receive flavor-specific default properties matching the screenshots as closely as possible while using current theme colors.

Recommended defaults:
- Header: `Roboto`, `48`, bold, white, centered, middle
- Text: `Roboto`, `30`, bold, black, top-aligned, transparent fill
- Caption: `Roboto`, `24`, bold, black, top-aligned, transparent fill

Use empty text (`""`) for new body/caption blocks so placeholder mode is visible immediately after drop.

### 4. Add lightweight text editing

Use the existing `onUpdateText` path and add a simple double-click edit action for text blocks.

This can be a minimal prompt-based editor for now. It is enough to satisfy:
- placeholder visible initially
- placeholder removed after text is entered

Apply to:
- header
- body text
- caption

### 5. Keep nested layout math unchanged

Do not rework the nested layout engine again.

Only ensure:
- empty placeholders respect content margins
- child rendering still uses local coordinates inside the section/title group
- resize handles continue to operate on nested layouts

## Files Expected To Change

- `src/nodes/TextNode.jsx`
- `src/nodes/ImageNode.tsx`
- `src/components/poster/posterReducer.js`
- `src/components/canva/CanvasArea.jsx`
- `src/scisketch/scene/sceneGraph.ts` if extra text props need typing

## Verification

1. Drop a text block into a section: dashed boundary + placeholder text should appear.
2. Double-click the text block, enter content: dashed boundary should disappear.
3. Drop an image block: dashed image placeholder should appear until an image URL exists.
4. Auto-caption under image should render as a text block flavor, with dashed placeholder until caption text is entered.
5. Header/body/caption typography should differ by subtype defaults.
6. Nested resize handles should still render and function.
