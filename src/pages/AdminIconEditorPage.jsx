import SketchPage from './SketchPage';

// Phase 3d -- mounts the same illustration editor customers use, with
// adminMode=true so a symbol's "Publish as icon" action (Phase 9c/9f)
// publishes to the admin endpoint instead of downloading, and the
// customer publish-to-template button is hidden. Reuses SketchPage as-is
// rather than forking CanvasArea/TopBar, per the Phase 3 design constraint.
export default function AdminIconEditorPage() {
    return <SketchPage mode="illustration" adminMode={true} />;
}
