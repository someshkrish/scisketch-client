# PDB Module Context

This folder centralizes all protein visualization and discovery components.

## Components

### `PdbPanel.jsx`
- **Role**: Sidebar integration for PDB functionality.
- **Features**:
  - Search PDB by ID.
  - Local file upload (`.pdb`, `.cif`).
  - History of recent searches.
  - Triggers the `ProteinViewerModal`.

### `ProteinViewerModal.jsx`
- **Role**: Main 3D visualization surface.
- **Engine**: Powered by Mol* (`pdbe-molstar`).
- **Features**:
  - Ribbon/Cartoon representations.
  - Sequence-aware coloring.
  - Interactive camera controls.
  - **Export Flow**: "Save & Insert" captures a canvas snapshot, converts to Base64, and dispatches an `ADD_SHAPE` action with `type: 'image'`.
- **UX**: Implements a `Saving...` overlay via `isSaving` state to handle the asynchronous nature of high-quality image capture.

## Integration
- Communicates with the main `CanvaSlide` state via the `onAddShape` prop passed through `PdbPanel`.
- Uses centralized theme colors (`src/theme/colors.js`) for its own UI elements.
