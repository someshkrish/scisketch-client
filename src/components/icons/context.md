# Icons Context

This folder is the icon asset source-of-truth: licensed SVG archives plus indexing/export scripts used by the app and external tooling.

## Folder Model
- License-first directory layout:
	- `cc-0/`, `cc-by-3.0/`, `cc-by-4.0/`, `cc-by-sa-*`, `mit/`, `bsd/`, etc.
- Within each license: category folders.
- Within each category: author folders.
- Within each author folder: SVG files.

Canonical scan assumption in scripts:
- `./<license>/<category>/<author>/<icon>.svg`

## Metadata Generation Flow

### `index.py`
- Walks all SVGs using glob pattern over the 4-level structure.
- Produces:
	- `icons.json` (flat icon records with `name`, `category`, `license`, `author`)
	- `categories.json` (unique category list with `All_icons` prepended)
- Author names are normalized from folder names by replacing `_` with space.

### `drawiolib.py`
- Encodes SVG files into draw.io library XML entries (base64 data URLs).
- Enriches title text with license + author attribution.
- Uses internal license metadata map for name/modules/url descriptions.
- Computes icon dimensions from `viewBox` (fallback to width/height or defaults).
- Writes categorized draw.io XML libraries and a `categories.json` summary for draw.io output.
- Drops generated libraries larger than threshold (50 MB) to avoid unusable artifacts.

## Runtime/Consumer Expectations
- UI layers that consume icon JSON depend on stable fields:
	- `name`, `category`, `license`, `author`
- Category filtering assumes `categories.json` and `icons.json` stay aligned.

## License and Compliance Notes
- Do not move assets across license roots unless legal metadata is updated.
- Keep license text files (`LICENSE`) intact in each license subtree.
- If adding new license families, update script mappings (`drawiolib.py`) so attribution output remains valid.

## Operational Guidance
- Re-run metadata scripts after bulk icon additions/removals/renames.
- Validate resulting JSON for duplicate names and category drift.
- Keep script assumptions aligned with physical folder depth and naming conventions.
