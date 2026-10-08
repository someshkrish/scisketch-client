/**
 * "Select these nodes on the canvas" from outside the canvas (the top bar's lint panel). Selection state lives inside CanvasArea, which is not an
 * ancestor of the top bar, so this tiny publish/subscribe channel (same idea as liveSceneGraph) carries the request across. CanvasArea subscribes
 * and applies it through its own updateSelection, so selection behaves exactly as if the user had clicked.
 */
const listeners = new Set();

export function requestNodeSelection(nodeIds) {
    const ids = (nodeIds || []).filter(Boolean);
    if (ids.length) listeners.forEach((l) => l(ids));
}

/** @returns an unsubscribe function */
export function subscribeNodeSelection(listener) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}
