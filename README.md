# React Components and Patterns Gist

## 1. Primitive Hooks Usage
- **`useState`**: Extensively used across the application for managing local component state (e.g., UI toggles, input values, active selections).
- **`useEffect`**: Heavily used for side effects such as DOM event listeners, fetching/saving state to `localStorage`, and managing external interactions (like updating scene graphs and registering handlers).
- **`useRef`**: Used for accessing DOM elements directly (e.g., `canvasRef`), holding mutable values that do not trigger re-renders, and storing class instances (like the `Selection` manager). 
- **`useCallback`**: Widely used to memoize event handlers and functions passed down as props to avoid unnecessary re-renders of child components (e.g., undo/redo handlers in `IllustrationPage`).
- **`useMemo`**: Utilized for caching expensive computations or derived state (e.g., determining the active slide in `CanvaSlide.jsx`).
- **`useLayoutEffect`**: Used for precise DOM read/measurements before the browser paints (e.g., tooltips and canvas dimensions).
- **`useReducer`**: Employed in `CanvaSlide.jsx` (via `useReducer(slidesReducer, null, initializer)`) to handle complex state logic involving multiple sub-values (managing slides, history, dimensions, and adding/removing shapes).

## 2. Protein Viewer (PDB) Integration
- **`src/components/pdb/`**: A dedicated module for protein structure visualization using Mol*.
- **`ProteinViewerModal.jsx`**: Handles 3D rendering, styling (ribbon, sequence coloring), and snapshot export to canvas.
- **`PdbPanel.jsx`**: Provides search and upload interface for PDB structures within the sidebar.
- **Improved UX**: Includes loading overlays during "Save & Insert" operations to provide visual feedback during high-latency snapshot captures.

## 3. Custom Hooks
- **`useSelection` (`components/canva/tools/Selection.js`)**: A custom hook acting as a React functional wrapper around a `Selection` class. It manages scene graph selections efficiently and links the imperative Object-Oriented structure to React's lifecycle.
- **`useMessageBox` (`components/ui/MessageBox.jsx`)**: An imperative notification hook. It maintains a queue of messages and provides functions like `showMessage` and `dismiss`, along with a `MessageBoxPortal` to render toast/dialog notifications globally or locally.

## 3. Specific Design Patterns
- **Reducer Pattern for Complex State Management**: The codebase delegates complex state transformations (like the Canva slide's history, layers, properties) to a dedicated reducer (`slidesReducer`), keeping the main component clean and organized.
- **Class Instance to Ref Pattern (OOP in Hooks)**: As seen in `useSelection`, the codebase bridges Object-Oriented logic with functional components by instantiating a class inside `useRef` and updating its dependencies via `useEffect`.
- **Imperative UI / Portal Pattern**: The `useMessageBox` hook leverages a custom portal and imperative triggering to easily sprout UI components (toasts, modals) from any layer in the component tree without prop drilling state down.
- **Prop Drilling for Top-Level Callbacks**: Callbacks (like `onRegisterUndoRedoHandlers` in `CanvaSlide.jsx`) are passed down as props to register deeply-nested event executions backwards up to top-level UI orchestrators (like `IllustrationPage.jsx`).
- **Centralized Initialization**: Using an `initializer` function for `useReducer` to lazily process and load local storage data or initial figures, preventing expensive operations on every render.
- **No Global Context API**: The project appears to rely mainly on component-based state, prop drilling, and `useReducer` to manage state, rather than utilizing React's `useContext` or global state managers like Redux or Zustand.
