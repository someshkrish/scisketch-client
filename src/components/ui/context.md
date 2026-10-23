# UI Context

This folder contains reusable primitives used across canvas settings and dataset graph configuration UIs.

## Component Catalog

### `CustomDropdown.jsx`
- Single-select dropdown with outside-click close.
- Supports:
	- label + placeholder
	- disabled options
	- optional sub-label display
	- `disabled` (greys the trigger and blocks opening) and `buttonStyle` (inline style on the trigger, for theme-token colours that Tailwind classes can't express)
- Trigger and option buttons are `type="button"`, so it is safe inside a `<form>`.
- Class overrides via `buttonClassName` / `itemClassName` need the `!` important prefix (e.g. `!h-7`); plain overrides lose to the built-in classes.
- Replaces every bare `<select>` in the editor panels (line effect, text curve/font/spacing, blend mode, transform units, icon taxonomy, admin plan).
- Used heavily by graph creator configuration.
- The menu opens downward by default but flips upward on its own when the field is near the bottom of the window and the list would not fit below (so it is never squeezed into a sliver); `direction="up"` forces upward.
- The menu is portalled with `z-index: 10050` so it opens ABOVE `ConfirmDialog` (overlay `10000`); keep it above any modal layer you add, or a dropdown inside a dialog will open hidden behind it.

### `PageLoader.jsx` / `ErrorBoundary.jsx`
- Generic fallbacks for code-split UI. `PageLoader` is the `<Suspense fallback>` (props: `fullscreen`, default true). `ErrorBoundary` (class) catches render errors and failed lazy-chunk loads (props: `variant` `'page'|'compact'`, `resetKey` — change it, e.g. route pathname, to clear a caught error).
- Chunk-load failures (offline / new deploy) offer **Reload** only — `React.lazy` caches the rejected promise, so a re-render can't recover; other errors offer **Try again** + Go home. `isChunkLoadError(err)` is exported.
- Used by: `App.jsx` (every lazy route), `utils/MountOnFirstOpen.jsx` (lazy modals, `compact`).

### `ConfirmDialog.jsx`
- Centered modal dialog (icon badge, title, message, action row). Props: `visible`, `title`, `message` (string / ReactNode), `variant` (`default|warning|error|success`), `icon`, `actions`, `saving`, `width` (px, default 420, capped at 92vw — use it for dialogs with a form or wide content), `onBackdropClick`.
- `actions`: `[{ label, onClick?, variant?: 'primary'|'secondary'|'danger', disabled?, menu?: [{ label, description?, onClick, disabled? }] }]`.
	- **Dropdown action:** give an action a `menu` (and no `onClick`) to group several related choices behind ONE button — label + chevron opens a floating list (portal, flips upward when there is no room, closes on outside click / Esc / selection). Use it instead of showing three or more competing buttons.
	- **Split action:** give it both `onClick` and `menu` — the label runs `onClick`, the chevron opens the alternatives.
	- Menu items may carry a one-line `description` shown under the label.
- Used by: account settings (disconnect, preferred slides provider), slides Play (connect / choose drive), cloud folder dialogs (`features/cloud/GoogleFolderChoice.jsx` groups "create new" / "choose existing" in a dropdown action).

### `CheckRow.jsx`
- One labelled tick box in a list of choices. A real (visually hidden) checkbox underneath, drawn in the brand colours.
- Props: `checked`, `onChange(nextChecked)`, `label`, `description` (optional second line), `disabled`.
- Use it for short lists of independent yes/no choices (e.g. the permissions on the OAuth consent screen). For a long list or a compact form field use `MultiSelectDropdown` instead.
- Used by: `features/oauth/OAuthConsentPage.jsx`.

### `ImagePicker.jsx`
- One picture, chosen three ways: pick a file, drop a file on the box, or paste a screenshot from the clipboard (Ctrl+V / Cmd+V anywhere in the window while it is shown, or the "Paste from clipboard" button).
- Props: `file` (the chosen `File` or null, controlled), `onChange(file | null)`, `maxMb` (default 10), `disabled`.
- Refuses an unsupported type (PNG, JPEG, GIF, WebP only) or an over-size file with a message, and shows a preview with name and size once chosen. It uploads nothing: the parent sends the `File`.
- The clipboard button needs a click and the browser asks the user the first time, so it can fail; Ctrl+V always works and the hint says so. The paste listener ignores pastes into text boxes.
- Strings are `imagePicker.*`. Used by: `features/notes/AddNoteDialog.jsx`.

### `PdfPicker.jsx`
- One PDF, chosen by picking a file or dropping it on the box (no clipboard: a PDF is not something people paste).
- Props: `file` (the chosen `File` or null, controlled), `onChange(file | null)`, `maxMb` (default 20), `disabled`.
- Refuses a non-PDF (by type or `.pdf` name) or an over-size file with a message; the server checks the real contents. Uploads nothing: the parent sends the `File`.
- Strings are `pdfPicker.*`. Used by: `features/notes/AddNoteDialog.jsx`.

### `Pagination.jsx`
- Page controls for a **server-paginated** list (Spring `Page`): "1-12 of 34" label, previous/next, and a numbered window (first, last and the neighbours of the current page, "..." for longer gaps).
- Props: `page` (0-based, the same index the API takes), `totalPages`, `totalElements`, `pageSize`, `onPageChange(page)`, `compact` (panels/popups), `disabled` (while loading). Renders nothing when `totalPages` is 0 and only the label when there is one page.
- Pair it with `features/imageImport/hooks/usePagedList` (resets to page 0 when the tab/search changes, drops stale responses). Window and label maths live in `features/imageImport/utils/paging.js` (unit tested).
- Used by: the import pickers and the illustration Graphs panel (`features/imageImport`).

### `MultiSelectDropdown.jsx`
- Multi-select variant with count summary and select-all behavior.
- Emits full selected array via `onChange`.
- Used for matrix/wide data column selection.

### `NumericInput.jsx`
- Numeric input with up/down steppers.
- Shift-modified larger stepping (`SHIFT_MULTIPLIER`).
- Enforces minimum clamp before callback emit.

### `ToolTip.jsx`
- Viewport-aware hover tooltip wrapper that renders through a portal and repositions on resize/scroll.
- Used for icon and compact control affordances.

### `ShortcutsHelp.jsx`
- Bottom-left shortcuts helper FAB rendered at page level (`IllustrationPage.jsx`).
- Shows OS-aware trigger icon:
	- macOS: command icon
	- Windows: windows icon
	- Linux: linux icon
- Hover/click opens a constrained shortcuts menu (`min(90vw, token width)` and `min(70vh, token max height)`).
- Lists navigation/editing shortcuts (arrow nudge, shift+nudge, group/ungroup, undo/redo, escape).
- Uses centralized `ui` theme tokens for FAB placement/size and menu colours.

### `MessageBox.jsx`
- **Plug-and-play** notification / dialog / inline banner component.
- Three layout modes:
	- `toast` — fixed-position, auto-dismiss with animated progress bar.
	- `dialog` — centered modal with backdrop blur + outside-click close.
	- `inline` — in-flow banner rendered at mount point.
- Five visual variants (`type` prop): `info`, `success`, `warning`, `error`, `confirm`.
	- Each maps to a colour scheme drawn from the SciSketch palette (`#2D4A3E`, `#2F8F6A`, `#F59E0B`, `#DC2626`).
	- Auto-selects a Lucide icon per variant; callers can override or hide via `icon` prop.
- Props:
	| Prop | Type | Default | Notes |
	|------|------|---------|-------|
	| `visible` | boolean | `true` | Controls mount/unmount |
	| `type` | `"info"\|"success"\|"warning"\|"error"\|"confirm"` | `"info"` | Visual variant |
	| `mode` | `"toast"\|"dialog"\|"inline"` | `"toast"` | Layout mode |
	| `title` | string / ReactNode | — | Optional bold heading |
	| `message` | string / ReactNode | — | Body text (required) |
	| `icon` | ReactNode / `false` | auto | Override or hide |
	| `closable` | boolean | `true` | Show close button |
	| `duration` | number (ms) | `4000` | Auto-dismiss for toast (0 = never) |
	| `position` | 6 placements | `"top-right"` | Toast anchor position |
	| `actions` | `[{ label, onClick, variant?, closeOnClick? }]` | `[]` | Buttons: `primary` / `secondary` / `danger` |
	| `onClose` | function | — | Callback on dismiss |
	| `className` | string | `""` | Extra classes on outermost wrapper |
- Animations: fade + scale entry/exit (`200ms ease-out`), shrinking progress bar for toast auto-dismiss.
- Accessibility: `role="alert"` for error type, `role="status"` otherwise; close button has `aria-label`.

#### `useMessageBox` hook (exported from same file)
- Imperative fire-and-forget API for toast notifications.
- Returns `{ showMessage, dismiss, dismissAll, MessageBoxPortal }`.
- `showMessage(opts)` — push a toast with any `MessageBox` prop; returns an `id` for manual dismiss.
- `MessageBoxPortal` — render once at a high-level mount point; auto-stacks multiple toasts vertically.
- Used in `CanvasArea.jsx` for group/ungroup feedback toasts.

### `PasswordStrengthMeter.jsx`
- Purely presentational 4-segment strength bar + label for password fields.
- Props: `score` (0-4, from `features/auth/passwordPolicy.evaluatePassword`), `label` (already-translated string).
- Owns no domain/i18n logic -- caller computes the score and translates the label.
- Used by `AuthPage.jsx` (signup) and `AccountSettingsPage.jsx` (set/change password).

### `PaletteSwatches.jsx`
- SciSketch palette v2 swatch grid (11 families x 6 steps) for the editor colour fields. Hex values live in one config, `@/theme/palette` (`PALETTE_V2`), copied from `SciSketch_Palette_v2.html`; the palette only grows, existing hexes never change.
- Props: `value` (current hex, ring on the matching swatch), `onPick(hex)`.
- Labels and tooltips are i18n (`palette.family.*`, `palette.step.*`, `palette.swatchLabel`).
- Used by `ShapeEditPanel.jsx` (`ColorRow`), `TextEditPanel.jsx` (text colour) and `LineEditPanel.jsx` (stroke) behind a small palette toggle.

### Other primitives in folder
- `MenuItem.jsx`: menu row primitive (used in slider/options menus).
- `ResizeTooltip.jsx`: transient size overlay during canvas resize interactions.

## Shared UX Patterns
- Close-on-outside-click for popup primitives (dropdowns, dialog MessageBox).
- Compact text sizing and constrained widths to support dense control panels.
- Callback-first architecture: primitives do not own domain state.
- Auto-dismiss with visual countdown for transient notifications (MessageBox toast mode).

## Data and Event Contracts
- Controlled inputs expected for all value-bearing components (`value` + `onChange`).
- Parent components must provide valid options arrays (`{value,label}`) and stable keys.
- For performance-sensitive flows, parent should debounce expensive updates (done in canvas settings).
- MessageBox: `onClose` is called after exit animation completes (200ms delay); actions auto-close unless `closeOnClick: false`.
- `useMessageBox`: callers must render `<MessageBoxPortal />` in JSX for toasts to appear.

## Styling / Theme Notes
- All colour tokens are centralized in `src/theme/colors.js`. No component should hardcode hex values.
- Components in this folder import from the theme as follows:
  - `CustomDropdown.jsx` → `brand` (primary, secondary, border, scrollbar colours)
  - `MultiSelectDropdown.jsx` → `brand` (primary, secondary, border)
  - `NumericInput.jsx` → `brand` (accent for focus ring and hover)
  - `MessageBox.jsx` → `brand`, `feedback`, `tw` (semantic colour schemes, button variants)
  - `ResizeTooltip.jsx` → `ui` (tooltipBg, tooltipText)
  - `ShortcutsHelp.jsx` → `ui` (FAB offset/size/icon size, FAB bg/hover/text, panel bg/border/title/text/key, panel width/max-height)
  - `MenuItem.jsx` → `tw` (textPrimary for check icon)
  - `PasswordStrengthMeter.jsx` → `strength` (track + level colours)
- MessageBox theme is driven by `feedback.*` export: `info`, `success`, `warning`, `error`, `danger`.
- If introducing new primitives, align with panel look-and-feel and import colours from `src/theme/colors.js`.
- Glassmorphism: `backdrop-blur-xl`, `shadow-[0_0_12px_0_rgba(0,0,0,0.10)]`, `rounded-xl` — matches TopBar and canvas overlay style.

## Maintenance Checklist
- Keep prop names and behavior consistent between single and multi select variants.
- Document any keyboard accessibility updates here (arrow navigation, enter selection, etc.) when added.
- Keep shortcuts list in `ShortcutsHelp.jsx` synced with actual bindings in `CanvaSlide.jsx` and `canva/CanvasArea.jsx`.
- When adding new MessageBox `type` variants, extend the `feedback` export in `src/theme/colors.js` and add matching icon import.
- Toast z-index is `9999`; avoid conflicts with other fixed overlays (context menus, transform panel).
- Never hardcode hex colours; import from `src/theme/colors.js` (`brand`, `tw`, `feedback`, or `ui`).
