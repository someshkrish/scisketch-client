# SciSketch

SciSketch is a specialized web-based design and illustration tool tailored for scientists and researchers. It enables the creation of high-quality scientific illustrations, dynamic posters, and data-driven graphs through an intuitive, canvas-based interface.

## Key Features
- **Illustration Mode**: Multi-slide 2D vector drawing with specialized scientific shapes.
- **Poster Mode**: Dynamic layout engine for academic posters with auto-adjusting sections.
- **PDB Integration**: Direct search and 3D visualization of protein structures via Mol*, with the ability to export snapshots to the canvas.
- **Data Visualization**: Integrated graph creation and dataset management.

## Languages & Technologies
- **JavaScript (ES6+)**: Core application logic and React components.
- **TypeScript**: Used for complex engine logic (e.g., Poster Layout Engine).
- **React**: UI framework for component-based architecture.
- **Konva / React-Konva**: 2D Canvas rendering engine for high-performance vector manipulation.
- **Tailwind CSS**: Utility-first styling for modern, responsive UI.

## Directory Structure

The project follows a **Feature-Based Architecture** to ensure scalability and maintainability:

```
scisketch-client/
├── public/                 # Static assets (logos, favicons)
├── src/
│   ├── assets/             # Global static media and icons
│   ├── components/         # Cross-feature UI components
│   │   └── ui/             # Atomic UI elements (Buttons, Inputs, Tooltips)
│   ├── features/           # Domain-driven feature modules
│   │   ├── auth/           # Authentication logic and context
│   │   ├── dashboard/      # Project management and dashboard UI
│   │   ├── dataset/        # Data management and dataset processing
│   │   ├── graph/          # Data visualization and charting logic
│   │   ├── pdb/            # 3D Protein visualization (Mol* integration)
│   │   ├── poster/         # Poster layout engine, nodes, and reducers
│   │   └── sketch/         # Core illustration, canvas, and slide logic
│   ├── layouts/            # Shared page structures (Protected layouts, etc.)
│   ├── pages/              # Route-level page orchestrators
│   ├── services/           # External API clients (Sketch API, Cloud sync)
│   ├── store/              # Shared global actions and reducers
│   ├── theme/              # Design tokens, color palettes, and global styles
│   ├── types/              # Global TypeScript type definitions
│   └── utils/              # Shared helpers, renderers, and canvas tools
├── specs/                  # Technical specifications and research docs
├── Dockerfile              # Container configuration
├── tailwind.config.js      # Styling and design system config
├── webpack.config.js       # Build and module resolution config
└── package.json            # Dependencies and project scripts
```

## Adding a New Object / Shape / Line Type

Every object type is rendered by several independent consumers (palette, Konva canvas, SVG slide thumbnail, edit-panel registry, PPTX export). Use the checklist in [`src/utils/ShapeGuide.md`](src/utils/ShapeGuide.md) — it lists the exact file and function for each step, per category (geometric shape, line/brush, path, image, creation tool), plus gotchas and a 2-minute verification recipe. Summary:

1. Palette entry — `src/data/shapesAndLines.jsx`
2. Canvas case — `KonvaShapeRenderer.render` in `src/utils/ShapeUtils.jsx`
3. Geometry (thumbnail, convert-to-path) — `shapeToPathDescriptors` + `CONVERTIBLE_SHAPE_TYPES` in `src/utils/PathGeometry.js` (lines/brushes: `src/utils/svgLineShapes.jsx`)
4. Edit panel — `editPanelRegistry.js`
5. Layer name / PPTX — only if needed

## Import & Barrel Rules

To maintain clean and predictable module resolution, the project enforces the following rules:

### 1. Barrel Imports
Every folder under `features/` or `components/ui/` must contain an `index.js` file (Barrel file). This file serves as the public API for that module.
- **Internal Imports**: Components within a feature can import each other using relative paths.
- **External Imports**: When a component needs to import from another feature, it **must** import from the feature's root (barrel) using the `@/features/` path alias.

**Correct:**
```javascript
import { SideBar, SketchActions } from '@/features/sketch';
```

**Incorrect:**
```javascript
import SideBar from '../../sketch/components/SideBar';
```

### 2. Path Aliases
Always use path aliases for clarity and to avoid complex relative paths:
- `@/features/*` -> `src/features/*`
- `@/components/*` -> `src/components/*`
- `@/utils` -> `src/utils`
- `@/services` -> `src/services`

---
© 2026 SciSketch Team. All rights reserved.

## Deploying without an `/api` proxy (e.g. Zoho Catalyst Slate)

By default the client calls `/api/...` and relies on a same-origin proxy (Vercel rewrite, nginx, dev server).
Hosts with no proxy rules set the **build-time** env var `API_BASE_URL` (e.g. `https://scisketch-server.onrender.com`);
`src/utils/apiBase.js` then rewrites `/api/x` to `<API_BASE_URL>/x` for `fetch` and image loads. Leave it unset for proxied builds.
The server must allow that origin with credentials (CORS) and issue `SameSite=None; Secure` cookies for this to work.
`npm run build` also mirrors `dist/` to `build/` (Slate's default output path).
