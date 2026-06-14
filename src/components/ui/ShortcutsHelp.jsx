import { useMemo, useState } from "react";
import { Command, Keyboard } from "lucide-react";
import { FaLinux, FaWindows } from "react-icons/fa";
import { ui } from "@/theme/colors";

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
  const [isOpen, setIsOpen] = useState(false);
  const [isButtonHovered, setIsButtonHovered] = useState(false);
  const platform = useMemo(() => detectPlatform(), []);
  const modifier = platform === "mac" ? "Cmd" : "Ctrl";
  const redoShortcut =
    platform === "mac" ? "Cmd + Shift + Z (or Cmd + Y)" : "Ctrl + Y (or Ctrl + Shift + Z)";

  const shortcuts = [
    { section: "Tools" },
    { keys: "V", action: "Select tool" },
    { keys: "P", action: "Toggle pencil tool" },
    { keys: "B", action: "Toggle brush tool" },
    { keys: "T", action: "Toggle text tool" },
    { section: "Navigation" },
    { keys: `${modifier} + Scroll`, action: "Zoom in / out" },
    { keys: "Scroll", action: "Pan canvas" },
    { section: "Edit" },
    { keys: `${modifier} + Z`, action: "Undo" },
    { keys: redoShortcut, action: "Redo" },
    { keys: `${modifier} + G`, action: "Group selected object(s)" },
    { keys: `${modifier} + Shift + G`, action: "Ungroup selected group" },
    { keys: `${modifier} + D`, action: "Duplicate selected object(s)" },
    { keys: "Delete / Backspace", action: "Delete selected object(s)" },
    { section: "Selection & Movement" },
    { keys: "←", action: "Move selected object(s) left by 1px" },
    { keys: "→", action: "Move selected object(s) right by 1px" },
    { keys: "↑", action: "Move selected object(s) up by 1px" },
    { keys: "↓", action: "Move selected object(s) down by 1px" },
    { keys: "Shift + Arrow", action: "Move selected object(s) by 10px" },
    { section: "Brush" },
    { keys: "Click", action: "Add brush point" },
    { keys: "Enter", action: "Finish brush stroke" },
    { keys: "Esc", action: "Clear selection / exit current mode" },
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
        aria-label="Show keyboard shortcuts"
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
          Shortcuts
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
