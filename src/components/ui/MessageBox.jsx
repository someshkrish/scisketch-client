import { useState, useEffect, useRef, useCallback } from "react";
import {
  Info,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
  X,
} from "lucide-react";
import { brand, feedback, tw } from '../../theme/colors';

/* ──────────────────────────────────────────────────────────────
   Theme tokens — aligned with the SciSketch canvas palette
   ────────────────────────────────────────────────────────────── */
const THEME = {
  info: {
    bg: `bg-[${feedback.info.bg}]`,
    border: `border-[${feedback.info.border}]`,
    text: `text-[${feedback.info.text}]`,
    icon: <Info size={18} className={`text-[${feedback.info.accent}] shrink-0`} />,
    accent: feedback.info.accent,
  },
  success: {
    bg: `bg-[${feedback.success.bg}]`,
    border: `border-[${feedback.success.border}]`,
    text: `text-[${feedback.success.text}]`,
    icon: <CheckCircle2 size={18} className={`text-[${feedback.success.accent}] shrink-0`} />,
    accent: feedback.success.accent,
  },
  warning: {
    bg: `bg-[${feedback.warning.bg}]`,
    border: `border-[${feedback.warning.border}]`,
    text: `text-[${feedback.warning.text}]`,
    icon: <AlertTriangle size={18} className={`text-[${feedback.warning.accent}] shrink-0`} />,
    accent: feedback.warning.accent,
  },
  error: {
    bg: `bg-[${feedback.error.bgLight}]`,
    border: `border-[${feedback.error.border}]`,
    text: `text-[${feedback.error.text}]`,
    icon: <XCircle size={18} className={`text-[${feedback.error.accent}] shrink-0`} />,
    accent: feedback.error.accent,
  },
  confirm: {
    bg: `bg-[${feedback.info.bg}]`,
    border: `border-[${feedback.info.border}]`,
    text: `text-[${feedback.info.text}]`,
    icon: <HelpCircle size={18} className={`text-[${feedback.info.accent}] shrink-0`} />,
    accent: feedback.info.accent,
  },
};

/* ──────────────────────────────────────────────────────────────
   MessageBox — plug-and-play, modular message component
   ────────────────────────────────────────────────────────────── 

   Props
   ─────
   ● visible       : boolean              — controls mount/unmount
   ● type          : "info"|"success"|"warning"|"error"|"confirm"
   ● mode          : "toast"|"dialog"|"inline"
                      toast   → fixed position, auto-dismiss
                      dialog  → centered modal with backdrop
                      inline  → rendered in-flow at mount point
   ● title         : string | ReactNode   — optional bold heading
   ● message       : string | ReactNode   — body text (required)
   ● icon          : ReactNode | false     — override or hide icon
   ● closable      : boolean (default true)
   ● duration      : number (ms)  — auto-dismiss for toast (default 4000, 0 = never)
   ● position      : toast placement "top-right"|"top-left"|"bottom-right"|"bottom-left"|"top-center"|"bottom-center"
   ● actions       : [{ label, onClick, variant? }]
                      variant: "primary" | "secondary" | "danger"
   ● onClose       : () => void
   ● className     : string — extra classes on outermost wrapper
   ────────────────────────────────────────────────────────────── */

/* ────── position map for toast mode ────── */
const POSITION_CLASSES = {
  "top-right": "top-4 right-4",
  "top-left": "top-4 left-4",
  "top-center": "top-4 left-1/2 -translate-x-1/2",
  "bottom-right": "bottom-4 right-4",
  "bottom-left": "bottom-4 left-4",
  "bottom-center": "bottom-4 left-1/2 -translate-x-1/2",
};

/* ────── action button style map ────── */
const btnBase =
  "px-3 py-1.5 text-xs font-medium rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1";
const BTN_VARIANTS = {
  primary: (accent) =>
    `${btnBase} text-white hover:opacity-90 focus:ring-[${accent}]`,
  secondary: () =>
    `${btnBase} bg-white border border-[${brand.border}] text-[${brand.primary}] hover:bg-[${brand.secondary}] focus:ring-[${brand.primary}]`,
  danger: () =>
    `${btnBase} bg-[${feedback.danger.bg}] text-white hover:bg-[${feedback.danger.hover}] focus:ring-[${feedback.danger.bg}]`,
};

export default function MessageBox({
  visible = true,
  type = "info",
  mode = "toast",
  title,
  message,
  icon,
  closable = true,
  duration = 4000,
  position = "top-right",
  actions = [],
  onClose,
  className = "",
}) {
  const [show, setShow] = useState(false);
  const timerRef = useRef(null);
  const boxRef = useRef(null);
  const theme = THEME[type] || THEME.info;

  /* ── mount / animate-in ── */
  useEffect(() => {
    if (visible) {
      // small rAF delay so the enter transition fires
      requestAnimationFrame(() => setShow(true));
    } else {
      setShow(false);
    }
  }, [visible]);

  /* ── auto-dismiss for toast ── */
  useEffect(() => {
    if (mode === "toast" && duration > 0 && visible) {
      timerRef.current = setTimeout(() => handleClose(), duration);
      return () => clearTimeout(timerRef.current);
    }
  }, [visible, duration, mode]);

  /* ── close-on-outside-click for dialog ── */
  useEffect(() => {
    if (mode !== "dialog" || !visible) return;
    const handler = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        handleClose();
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [visible, mode]);

  const handleClose = useCallback(() => {
    setShow(false);
    // let exit animation finish before notifying parent
    setTimeout(() => onClose?.(), 200);
  }, [onClose]);

  if (!visible) return null;

  /* ── resolve icon ── */
  const resolvedIcon = icon === false ? null : icon ?? theme.icon;

  /* ── card content (shared across modes) ── */
  const card = (
    <div
      ref={boxRef}
      role={type === "error" ? "alert" : "status"}
      className={`
        border ${theme.border} ${theme.bg} rounded-xl
        shadow-[0_0_12px_0_rgba(0,0,0,0.10)]
        backdrop-blur-xl
        transition-all duration-200 ease-out
        ${show ? "opacity-100 translate-y-0 scale-100" : "opacity-0 -translate-y-2 scale-95"}
        ${mode === "inline" ? "w-full" : "w-80 max-w-[90vw]"}
        ${className}
      `}
    >
      {/* ── header row ── */}
      <div className="flex items-start gap-2.5 px-3.5 pt-3 pb-1">
        {resolvedIcon && <div className="mt-0.5">{resolvedIcon}</div>}

        <div className="flex-1 min-w-0">
          {title && (
            <p className={`text-sm font-semibold ${theme.text} leading-snug`}>
              {title}
            </p>
          )}
          <p
            className={`text-xs ${title ? "text-gray-600 mt-0.5" : `${theme.text} font-medium`} leading-relaxed`}
          >
            {message}
          </p>
        </div>

        {closable && (
          <button
            onClick={handleClose}
            className="p-0.5 rounded hover:bg-black/5 transition-colors shrink-0 mt-0.5"
            aria-label="Close"
          >
            <X size={14} className="text-gray-400" />
          </button>
        )}
      </div>

      {/* ── progress bar (toast auto-dismiss) ── */}
      {mode === "toast" && duration > 0 && (
        <div className="px-3.5 pt-1">
          <div className="h-[2px] rounded-full bg-black/5 overflow-hidden">
            <div
              className="h-full rounded-full"
              style={{
                backgroundColor: theme.accent,
                animation: `msgbox-shrink ${duration}ms linear forwards`,
              }}
            />
          </div>
        </div>
      )}

      {/* ── action buttons ── */}
      {actions.length > 0 && (
        <div className="flex items-center justify-end gap-2 px-3.5 pt-2 pb-3">
          {actions.map((action, i) => {
            const variant = action.variant || (i === actions.length - 1 ? "primary" : "secondary");
            const classes = BTN_VARIANTS[variant]
              ? BTN_VARIANTS[variant](theme.accent)
              : BTN_VARIANTS.secondary();
            return (
              <button
                key={i}
                onClick={() => {
                  action.onClick?.();
                  if (action.closeOnClick !== false) handleClose();
                }}
                className={classes}
                style={
                  variant === "primary"
                    ? { backgroundColor: theme.accent }
                    : undefined
                }
              >
                {action.label}
              </button>
            );
          })}
        </div>
      )}

      {/* ── bottom padding when no actions ── */}
      {actions.length === 0 && <div className="h-2.5" />}

      {/* ── keyframe injection (once) ── */}
      <style>{`
        @keyframes msgbox-shrink {
          from { width: 100%; }
          to   { width: 0%; }
        }
      `}</style>
    </div>
  );

  /* ── Toast: fixed-position layer ── */
  if (mode === "toast") {
    return (
      <div
        className={`fixed z-[9999] ${POSITION_CLASSES[position] || POSITION_CLASSES["top-right"]} pointer-events-auto`}
      >
        {card}
      </div>
    );
  }

  /* ── Dialog: centered modal with backdrop ── */
  if (mode === "dialog") {
    return (
      <div
        className={`
          fixed inset-0 z-[9999] flex items-center justify-center
          transition-colors duration-200
          ${show ? "bg-black/30 backdrop-blur-sm" : "bg-transparent"}
        `}
      >
        {card}
      </div>
    );
  }

  /* ── Inline: renders in document flow ── */
  return card;
}

/* ──────────────────────────────────────────────────────────────
   useMessageBox — imperative hook for fire-and-forget usage

   const { showMessage, MessageBoxPortal } = useMessageBox();
   showMessage({ type: "success", message: "Saved!" });
   // render <MessageBoxPortal /> once at root
   ────────────────────────────────────────────────────────────── */
export function useMessageBox() {
  const [queue, setQueue] = useState([]);
  const idRef = useRef(0);

  const showMessage = useCallback((opts) => {
    const id = ++idRef.current;
    setQueue((prev) => [...prev, { ...opts, id, visible: true }]);
    return id;
  }, []);

  const dismiss = useCallback((id) => {
    setQueue((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const dismissAll = useCallback(() => setQueue([]), []);

  const MessageBoxPortal = useCallback(
    () => (
      <>
        {queue.map((msg, index) => (
          <div
            key={msg.id}
            style={{
              // stack toasts vertically with offset
              ...(msg.mode !== "dialog" &&
                msg.mode !== "inline" && {
                  position: "fixed",
                  zIndex: 9999 + index,
                  // offset each toast by 80px
                  top: `${16 + index * 80}px`,
                  right: "16px",
                }),
            }}
          >
            <MessageBox
              {...msg}
              mode={msg.mode || "toast"}
              position={undefined} // we handle positioning via the wrapper
              onClose={() => dismiss(msg.id)}
              className={msg.mode !== "dialog" && msg.mode !== "inline" ? "!static" : ""}
            />
          </div>
        ))}
      </>
    ),
    [queue, dismiss]
  );

  return { showMessage, dismiss, dismissAll, MessageBoxPortal };
}
