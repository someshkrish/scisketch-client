import { useMemo, useState } from "react";
import { Command, Keyboard } from "lucide-react";
import { FaLinux, FaWindows } from "react-icons/fa";
import { ui } from "@/theme/colors";
import { useI18n } from "@/features/i18n";

const detectPlatform = () => {
  if (typeof navigator === "undefined") return "other";

  const platform = (navigator.userAgentData?.platform || navigator.platform || "").toLowerCase();
  const userAgent = (navigator.userAgent || "").toLowerCase();

  if (platform.includes("mac") || userAgent.includes("macintosh")) return "mac";
  if (platform.includes("win") || userAgent.includes("windows")) return "windows";
  if (platform.includes("linux") || userAgent.includes("linux")) return "linux";
  return "other";
};

const toPx = (value) => (typeof value === "number" ? `${value}px` : value);

const getIconForPlatform = (platform) => {
  if (platform === "mac") return <Command size={ui.shortcutsIconSize} />;
  if (platform === "windows") return <FaWindows size={ui.shortcutsIconSize - 2} />;
  if (platform === "linux") return <FaLinux size={ui.shortcutsIconSize} />;
  return <Keyboard size={ui.shortcutsIconSize} />;
};

export default function ShortcutsHelp({ showRuler = false }) {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const [isButtonHovered, setIsButtonHovered] = useState(false);
  const platform = useMemo(() => detectPlatform(), []);
  const modifier = platform === "mac" ? "Cmd" : "Ctrl";
  // Key names (V, Ctrl + Z, Esc, Enter, Delete / Backspace) stay as printed on the keyboard; the words that
  // are not key names (Scroll, Click, Arrow, "or") and every section and action text go through t().
  const scroll = t("sketch.shortcuts.key.scroll");
  const arrow = t("sketch.shortcuts.key.arrow");
  const or = t("sketch.shortcuts.key.or");
  const redoShortcut =
    platform === "mac" ? `Cmd + Shift + Z (${or} Cmd + Y)` : `Ctrl + Y (${or} Ctrl + Shift + Z)`;

  const shortcuts = [
    { section: t("sketch.shortcuts.section.tools") },
    { keys: "V", action: t("sketch.shortcuts.action.select") },
    { keys: "P", action: t("sketch.shortcuts.action.pencil") },
    { keys: "B", action: t("sketch.shortcuts.action.brush") },
    { keys: "T", action: t("sketch.shortcuts.action.text") },
    { section: t("sketch.shortcuts.section.navigation") },
    { keys: `${modifier} + ${scroll}`, action: t("sketch.shortcuts.action.zoom") },
    { keys: scroll, action: t("sketch.shortcuts.action.pan") },
    { section: t("sketch.shortcuts.section.edit") },
    { keys: `${modifier} + Z`, action: t("sketch.topBar.undo") },
    { keys: redoShortcut, action: t("sketch.topBar.redo") },
    { keys: `${modifier} + G`, action: t("sketch.shortcuts.action.group") },
    { keys: `${modifier} + Shift + G`, action: t("sketch.shortcuts.action.ungroup") },
    { keys: `${modifier} + D`, action: t("sketch.shortcuts.action.duplicate") },
    { keys: "Delete / Backspace", action: t("sketch.shortcuts.action.delete") },
    { section: t("sketch.shortcuts.section.selectionMovement") },
    { keys: "←", action: t("sketch.shortcuts.action.moveLeft") },
    { keys: "→", action: t("sketch.shortcuts.action.moveRight") },
    { keys: "↑", action: t("sketch.shortcuts.action.moveUp") },
    { keys: "↓", action: t("sketch.shortcuts.action.moveDown") },
    { keys: `Shift + ${arrow}`, action: t("sketch.shortcuts.action.moveBig") },
    { section: t("sketch.shortcuts.section.brush") },
    { keys: t("sketch.shortcuts.key.click"), action: t("sketch.shortcuts.action.brushAdd") },
    { keys: "Enter", action: t("sketch.shortcuts.action.brushFinish") },
    { keys: "Esc", action: t("sketch.shortcuts.action.escape") },
  ];

  return (
    <div
      className={`fixed z-50 ${showRuler ? "left-6" : "left-3"}`}
      style={{
        bottom: toPx(ui.shortcutsFabOffset),
      }}
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
    >
      <button
        type="button"
        aria-label={t("sketch.shortcuts.ariaLabel")}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        onMouseEnter={() => setIsButtonHovered(true)}
        onMouseLeave={() => setIsButtonHovered(false)}
        className="rounded-full shadow-lg flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-offset-2"
        style={{
          width: toPx(ui.shortcutsFabSize),
          height: toPx(ui.shortcutsFabSize),
          backgroundColor:
            isButtonHovered || isOpen ? ui.shortcutsFabHoverBg : ui.shortcutsFabBg,
          color: ui.shortcutsFabText,
          boxShadow: `0 10px 18px ${ui.shadow}`,
          outlineColor: ui.shortcutsFabBg,
        }}
      >
        {getIconForPlatform(platform)}
      </button>

      <div
        className={`absolute overflow-y-auto rounded-xl p-3 transition-all duration-150 ${
          isOpen ? "opacity-100 translate-y-0" : "opacity-0 translate-y-1 pointer-events-none"
        }`}
        style={{
          bottom: toPx(ui.shortcutsFabSize + 10),
          left: "0",
          width: `min(90vw, ${toPx(ui.shortcutsPanelWidth)})`,
          maxHeight: `min(80vh, ${toPx(ui.shortcutsPanelMaxHeight)})`,
          border: `1px solid ${ui.shortcutsPanelBorder}`,
          backgroundColor: ui.shortcutsPanelBg,
          boxShadow: `0 18px 36px ${ui.shadowLight}`,
        }}
      >
        <div
          className="text-xs font-semibold mb-2"
          style={{ color: ui.shortcutsPanelTitle }}
        >
          {t("sketch.shortcuts.title")}
        </div>
        <div className="space-y-1 text-xs" style={{ color: ui.shortcutsPanelText }}>
          {shortcuts.map((shortcut, i) =>
            shortcut.section ? (
              <div
                key={`section-${shortcut.section}`}
                className="font-semibold mt-2 mb-0.5 uppercase tracking-wide text-[10px]"
                style={{ color: ui.shortcutsPanelTitle, opacity: 0.7 }}
              >
                {shortcut.section}
              </div>
            ) : (
              <div key={`${shortcut.keys}-${i}`} className="flex items-start gap-2 leading-5 flex-wrap">
                <span
                  className="font-medium rounded px-1 py-0.5 text-[10px]"
                  style={{
                    color: ui.shortcutsPanelKey,
                    background: ui.shortcutsPanelBorder,
                    wordBreak: "break-word",
                  }}
                >
                  {shortcut.keys}
                </span>
                <span className="flex-1 min-w-0">{shortcut.action}</span>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
