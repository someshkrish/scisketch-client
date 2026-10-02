import { useSyncExternalStore } from 'react';

/**
 * Transient, per-slide "in-flight" scene graph (Observer pattern).
 *
 * Drag-move deliberately skips the React state push (see useCanvasInteraction, BF6) because
 * re-rendering the whole canvas subtree on every pointer move was the real cost. That left
 * the slide thumbnail -- which renders from committed state -- frozen until drop. This store
 * is the cheap side channel: drag-move publishes the latest scene graph here (coalesced to one
 * notification per animation frame) and only subscribers -- the slide thumbnails -- re-render.
 * Drag-end clears it once the committed state has caught up.
 */
const live = new Map();            // slideId -> sceneGraph
const listeners = new Set();
let frame = 0;

const notify = () => {
    frame = 0;
    listeners.forEach((l) => l());
};

const schedule = () => {
    if (frame) return;
    if (typeof requestAnimationFrame === 'function') {
        frame = requestAnimationFrame(notify); //rAF return a non 0 id when we pass our custom function as a callback. That callback will be executed during the next paint.
    }
    else notify();
};

export function publishLiveSceneGraph(slideId, sceneGraph) {
    if (!slideId || !sceneGraph) return;
    live.set(slideId, sceneGraph);
    schedule();
}

export function clearLiveSceneGraph(slideId) {
    if (!slideId || !live.has(slideId)) return;
    live.delete(slideId);
    // Immediate (not rAF): the committed state is pushed in the same tick, so thumbnails
    // switch straight back to it with no stale frame in between.
    if (frame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
    notify();
}

const subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener); // on unmounting the component which subscribed to this, this function will be executed to prevent leak.
};

/** The in-flight scene graph for this slide, or undefined when nothing is being dragged. */
export function useLiveSceneGraph(slideId) {
    return useSyncExternalStore(subscribe, () => live.get(slideId)); //getSnapShot funciton callback will be executed inside notify when the each listener is iterated and it's callbacks are invoked.
}
