# imageImport

Bring a slide or a graph into a poster or an illustration as a **new, independent PNG at a resolution the user chooses**. Server side: `ImportPickerController`, `ImageImportController`, `RenditionRenderService` (scisketch-server). Full decision log: `docs/graph-image-wiring/IMPLEMENTATION.md`.

## What the user sees
- **Poster:** click an empty image frame -> `AddImageMenu` (From illustration / From graph / Upload from device).
  - From illustration -> `IllustrationPickerModal` (Mine / Shared, paginated) -> `SlidePickerPopup` (slides with low-res previews) -> `ResolutionDialog` -> import -> image placed.
  - From graph -> `GraphPickerModal` (Mine / Shared / Uploads, paginated) -> `ResolutionDialog` -> import -> image placed. An upload from the Uploads tab or the device is placed directly (already the user's own file).
- **Illustration:** left rail **Graphs** item -> `GraphsPanel` (Create graph, Import PNG, Mine / Shared list) -> pick a graph -> `ResolutionDialog` -> image placed on the slide.

## Files
| File | Role |
| :--- | :--- |
| `components/PosterImageImport.jsx` | step machine for the poster flow; rendered by `CanvasArea` for posters |
| `components/GraphsPanel.jsx` | the illustration panel; rendered by `features/sketch/components/SideBar.jsx` |
| `components/PickerModal.jsx`, `ThumbCard.jsx` | shared modal shell and selectable card |
| `components/ResolutionDialog.jsx` | resolution choices with pixel and file size, plan limits, the "fixed at import" disclaimer |
| `hooks/usePagedList.js` | one page of a server-paginated list; resets on tab/search change, drops stale responses |
| `utils/resolution.js` | `planSlide`/`planGraph` -- **mirror `ImageImportService.planSlide` on the server** (same formula and caps); change both together |
| `utils/paging.js` | page window / range label maths for `components/ui/Pagination.jsx` |
| `graphSource.js` | reads a graph's saved record + data rows and builds the chart request; copies a graph image into the user's uploads |
| `../graph/utils/graphChartRequest.js` | the graph page's chart-request code, shared (the page imports it from here); `canRebuildGraph` says which chart types can be re-drawn from what is saved |

## Rules worth knowing
- The poster node stores only `url` (`/api/s3/download/{fileId}`), `fileId`, `importDpi`, `imagePxW`, `imagePxH`: **no link to the source** slide or graph.
- `dpi` in a poster import is the resolution **inside the frame**; in the illustration panel (no frame) it is relative to the graph's/slide's own size.
- Graphs whose chart type needs settings the server does not save (`canRebuildGraph` false) are offered only at the resolution they were saved at (copied, not re-drawn).
- Signed-out drafts (local id): the two server-backed sources are disabled; upload from device works.
- Unit tests: `npm run test:unit` (Node's built-in runner; the tested modules avoid `@/` imports so Node can load them).
