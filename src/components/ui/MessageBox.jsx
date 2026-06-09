import { useState, useEffect, useRef, useCallback } from "react";
import {
  Info,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
  X,
} from "lucide-react";
import { brand, feedback, tw } from '@/theme/colors';

/* ──────────────────────────────────────────────────────────────
   Theme tokens — aligned with the SciSketch canvas palette
   ────────────────────────────────────────────────────────────── */
const THEME = {
  info: {
    bg: feedback.info.bg,
    border: feedback.info.border,
    text: feedback.info.text,
    icon: <Info size={18} color={feedback.info.accent} className="shrink-0" />,
    accent: feedback.info.accent,
  },
  success: {
    bg: feedback.success.bg,
    border: feedback.success.border,
    text: feedback.success.text,
    icon: <CheckCircle2 size={18} color={feedback.success.accent} className="shrink-0" />,
    accent: feedback.success.accent,
  },
  warning: {
    bg: feedback.warning.bg,
    border: feedback.warning.border,
    text: feedback.warning.text,
    icon: <AlertTriangle size={18} color={feedback.warning.accent} className="shrink-0" />,
    accent: feedback.warning.accent,
  },
  error: {
    bg: feedback.error.bgLight,
    border: feedback.error.border,
    text: feedback.error.text,
    icon: <XCircle size={18} color={feedback.error.accent} className="shrink-0" />,
    accent: feedback.error.accent,
  },
  confirm: {
    bg: feedback.info.bg,
    border: feedback.info.border,
    text: feedback.info.text,
    icon: <HelpCircle size={18} color={feedback.info.accent} className="shrink-0" />,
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

const btnBase =
  "px-3.5 py-2 text-xs font-semibold rounded-xl transition-all active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-offset-1 shadow-sm";
const BTN_VARIANTS = {
  primary: () =>
    `${btnBase} text-white hover:opacity-95`,
  secondary: () =>
    `${btnBase} bg-white hover:bg-gray-50`,
  danger: () =>
    `${btnBase} bg-red-600 text-white hover:bg-red-700`,
};

const getTranslucentColor = (hex, opacityHex = "e6") => {
  if (typeof hex === "string" && hex.startsWith("#") && hex.length === 7) {
    return `${hex}${opacityHex}`;
  }
  return hex;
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
  const resolvedIcon = icon === false ? null : (
    <div
      className="p-1.5 rounded-full flex items-center justify-center shrink-0"
      style={{ backgroundColor: `${theme.accent}12` }}
    >
      {icon ?? theme.icon}
    </div>
  );

  const isToast = mode === "toast";
  const isDialog = mode === "dialog";
  const hasActions = actions.length > 0;

  /* ── card content (shared across modes) ── */
  const card = (
    <div
      ref={boxRef}
      role={type === "error" ? "alert" : "status"}
      style={{
        backgroundColor: (isToast || isDialog) ? getTranslucentColor(theme.bg, "f2") : theme.bg,
        borderColor: (isToast || isDialog) ? getTranslucentColor(theme.border, "40") : theme.border,
      }}
      className={`
        border rounded-2xl
        shadow-[0_12px_30px_rgba(45,74,62,0.12)]
        backdrop-blur-xl
        transition-all duration-300 ease-out
        ${show ? "opacity-100 translate-y-0 scale-100" : "opacity-0 -translate-y-3 scale-95"}
        ${mode === "inline" ? "w-full" : "w-80 max-w-[90vw]"}
        ${className}
      `}
    >
      {/* ── header row ── */}
      <div
        className={`flex ${title ? "items-start" : "items-center"} gap-3.5 px-4 pt-4 ${
          hasActions ? "pb-1.5" : "pb-4"
        }`}
      >
        {resolvedIcon}

        <div className="flex-1 min-w-0">
          {title && (
            <p style={{ color: theme.text }} className="text-sm font-semibold leading-snug tracking-tight">
              {title}
            </p>
          )}
          <p
            style={{ color: title ? undefined : theme.text }}
            className={`text-xs ${title ? "text-gray-600 mt-1" : "font-medium"} leading-relaxed`}
          >
            {message}
          </p>
        </div>

        {closable && (
          <button
            onClick={handleClose}
            className="p-1 rounded-full text-gray-400 hover:text-gray-600 hover:bg-black/5 active:bg-black/10 transition-all shrink-0 -mr-1"
            aria-label="Close"
          >
            <X size={14} strokeWidth={2.5} />
          </button>
        )}
      </div>

      {/* ── action buttons ── */}
      {hasActions && (
        <div className="flex items-center justify-end gap-2 px-4 pb-4 pt-1.5">
          {actions.map((action, i) => {
            const variant = action.variant || (i === actions.length - 1 ? "primary" : "secondary");
            const classes = BTN_VARIANTS[variant]
              ? BTN_VARIANTS[variant]()
              : BTN_VARIANTS.secondary();
            return (
              <button
                key={i}
                onClick={() => {
                  action.onClick?.();
                  if (action.closeOnClick !== false) handleClose();
                }}
                className={classes}
                style={{
                  ...(variant === "primary" && { backgroundColor: theme.accent }),
                  ...(variant === "secondary" && { borderColor: brand.border, color: brand.primary }),
                }}
              >
                {action.label}
              </button>
            );
          })}
        </div>
      )}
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
    () => {
      const toastMessages = queue.filter(msg => msg.mode !== "dialog" && msg.mode !== "inline");
      const dialogMessages = queue.filter(msg => msg.mode === "dialog");
      
      return (
        <>
          {/* Toast Stack */}
          {toastMessages.length > 0 && (
            <div className="fixed top-4 right-4 z-[9999] flex flex-col gap-3 pointer-events-none">
              {toastMessages.map((msg) => (
                <div key={msg.id} className="pointer-events-auto transition-all duration-300">
                  <MessageBox
                    {...msg}
                    mode={msg.mode || "toast"}
                    position={undefined}
                    onClose={() => dismiss(msg.id)}
                    className="!static"
                  />
                </div>
              ))}
            </div>
          )}
          
          {/* Dialogs */}
          {dialogMessages.map((msg) => (
            <MessageBox
              key={msg.id}
              {...msg}
              mode="dialog"
              onClose={() => dismiss(msg.id)}
            />
          ))}
        </>
      );
    },
    [queue, dismiss]
  );

  return { showMessage, dismiss, dismissAll, MessageBoxPortal };
}
