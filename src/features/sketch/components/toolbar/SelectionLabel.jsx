import React, { useRef, useLayoutEffect, useState } from 'react';

/**
 * BF3b -- shows what's currently selected, just under the selection box.
 * Shares CanvasArea's selectionClientRect with FloatingToolbar (BF5)
 * rather than computing its own idea of "the selection rect" (see
 * handoff.md, BF5/BF3b share this on purpose).
 *
 * Renders as an HTML overlay at constant screen size, not a Konva label
 * attached to the Transformer -- a Konva label inherits the stage
 * transform, so it would shrink to unreadable at low zoom and render
 * upside-down on a rotated selection.
 */
export const SelectionLabel = ({ position, containerRef, text }) => {
  const rootRef = useRef(null);
  const [placement, setPlacement] = useState({ left: -9999, top: -9999, visible: false });

  useLayoutEffect(() => {
    if (!position || !text || !rootRef.current || !containerRef?.current) {
      setPlacement((p) => (p.visible ? { ...p, visible: false } : p));
      return;
    }
    const labelRect = rootRef.current.getBoundingClientRect();
    const containerRect = containerRef.current.getBoundingClientRect();

    let left = position.x + position.width / 2 - labelRect.width / 2;
    let top = position.y + position.height + 8;
    // Flip above when there isn't room below -- the label's own height is
    // the margin, matching the spec's "within the label's height of the
    // viewport edge" trigger.
    if (top + labelRect.height > containerRect.height - 4) {
      top = position.y - labelRect.height - 8;
    }

    left = Math.max(4, Math.min(left, containerRect.width - labelRect.width - 4));
    top = Math.max(4, Math.min(top, containerRect.height - labelRect.height - 4));

    setPlacement({ left, top, visible: true });
  }, [position, containerRef, text]);

  if (!position || !text) return null;

  return (
    <div
      ref={rootRef}
      className="absolute z-40 pointer-events-none transition-all duration-200 ease-out"
      style={{ left: placement.left, top: placement.top, visibility: placement.visible ? 'visible' : 'hidden' }}
    >
      <div className="px-2 py-1 rounded-md bg-gray-900/80 text-white text-xs font-medium whitespace-nowrap shadow">
        {text}
      </div>
    </div>
  );
};
