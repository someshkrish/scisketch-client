import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const VIEWPORT_MARGIN = 8;
const TOOLTIP_GAP = 8;

export function Tooltip({ label, children }) {
  const triggerRef = useRef(null);
  const tooltipRef = useRef(null);
  const [visible, setVisible] = useState(false);
  const [position, setPosition] = useState({ top: -9999, left: -9999, ready: false });

  const updatePosition = () => {
    const triggerEl = triggerRef.current;
    const tooltipEl = tooltipRef.current;
    if (!triggerEl || !tooltipEl) return;

    const triggerRect = triggerEl.getBoundingClientRect();
    const tooltipRect = tooltipEl.getBoundingClientRect();

    const topCandidate = triggerRect.top - tooltipRect.height - TOOLTIP_GAP;
    const bottomCandidate = triggerRect.bottom + TOOLTIP_GAP;

    let top = topCandidate;
    if (topCandidate < VIEWPORT_MARGIN) {
      top = bottomCandidate;
    }
    if (top + tooltipRect.height > window.innerHeight - VIEWPORT_MARGIN) {
      top = Math.max(
        VIEWPORT_MARGIN,
        window.innerHeight - VIEWPORT_MARGIN - tooltipRect.height,
      );
    }

    const centerX = triggerRect.left + triggerRect.width / 2 - tooltipRect.width / 2;
    const left = Math.min(
      window.innerWidth - VIEWPORT_MARGIN - tooltipRect.width,
      Math.max(VIEWPORT_MARGIN, centerX),
    );

    setPosition({ top, left, ready: true });
  };

  useLayoutEffect(() => {
    if (!visible) {
      setPosition((prev) => ({ ...prev, ready: false }));
      return;
    }

    const rafId = requestAnimationFrame(updatePosition);
    const handleViewportChange = () => updatePosition();

    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [visible, label]);

  return (
    <span
      ref={triggerRef}
      className="inline-flex"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocusCapture={() => setVisible(true)}
      onBlurCapture={() => setVisible(false)}
    >
      {children}

      {visible &&
        createPortal(
          <span
            ref={tooltipRef}
            className={`
              fixed whitespace-nowrap
              bg-black/90 text-white text-[11px] font-medium rounded px-2 py-1
              pointer-events-none z-50 transition-[opacity,transform] duration-200 ease-out
              ${position.ready ? "opacity-100 scale-100 translate-y-0" : "opacity-0 scale-95 translate-y-1"}
            `}
            style={{ top: `${position.top}px`, left: `${position.left}px` }}
          >
            {label}
          </span>,
          document.body,
        )}
    </span>
  );
}
