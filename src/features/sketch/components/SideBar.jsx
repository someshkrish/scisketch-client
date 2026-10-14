import React, { useEffect, useRef, useState } from "react";
import {
    Search,
    Upload,
    Type,
    ArrowRight,
    Brush,
    Dna,
    PenTool,
    BarChart3,
} from "lucide-react";
import { LuShapes } from "react-icons/lu";
import IconsTemplatesPanel from "./IconsTemplatesPanel";
import { PdbPanel } from "@/features/pdb";
import BrushPanel from "./BrushPanel";
import TextPanel from "./TextPanel";
import UploadsPanel from "./UploadsPanel";
import GraphsPanel from "@/features/imageImport/components/GraphsPanel";
import { useI18n } from "@/features/i18n";
import { tw } from '@/theme/colors';

const Sidebar = ({
    sketchId = null,
    showRuler,
    onAddShape,
    selectedBrush,
    onSelectBrush,
    selectedBrushNodeId,
    onDeleteNode,
    activeSlide,
    onUpdateNodeProperties,
    pinnedBrushIds,
    onTogglePinnedBrush
}) => {
    const { t } = useI18n();
    const [activePanel, setActivePanel] = useState(null);
    const [closingPanel, setClosingPanel] = useState(null);
    const closeTimerRef = useRef(null);
    const PANEL_CLOSE_MS = 240;

    const iconPanelIds = ["search", "shapes", "lines"];

    const clearCloseTimer = () => {
        if (closeTimerRef.current) {
            clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
        }
    };

    const closePanelWithAnimation = (panelId) => {
        if (!panelId) return;
        clearCloseTimer();
        setClosingPanel(panelId);
        closeTimerRef.current = setTimeout(() => {
            setActivePanel((prev) => (prev === panelId ? null : prev));
            setClosingPanel(null);
            closeTimerRef.current = null;
        }, PANEL_CLOSE_MS);
    };

    const handlePanelToggle = (nextPanelId) => {
        if (activePanel === nextPanelId) {
            closePanelWithAnimation(nextPanelId);
            return;
        }

        if (activePanel) {
            const currentPanel = activePanel;
            closePanelWithAnimation(currentPanel);
            clearCloseTimer();
            setClosingPanel(currentPanel);
            closeTimerRef.current = setTimeout(() => {
                setActivePanel(nextPanelId);
                setClosingPanel(null);
                closeTimerRef.current = null;
            }, PANEL_CLOSE_MS);
            return;
        }

        setActivePanel(nextPanelId);
    };

    useEffect(() => {
        return () => clearCloseTimer();
    }, []);

    const sidebarItems = [
        { icon: Search, labelKey: "sketch.toolRail.search", id: "search" },
        { icon: Upload, labelKey: "sketch.toolRail.uploads", id: "uploads" },
        { icon: Type, labelKey: "sketch.toolRail.text", id: "text" },
        { icon: BarChart3, labelKey: "imageImport.panel.railLabel", id: "graphs" },
        { icon: ArrowRight, labelKey: "sketch.toolRail.lines", id: "lines" },
        { icon: Brush, labelKey: "sketch.toolRail.brush", id: "brush" },
        { icon: PenTool, labelKey: "sketch.toolRail.pen", id: "pen" },
        { icon: LuShapes, labelKey: "sketch.toolRail.shapes", id: "shapes" },
        { icon: Dna, labelKey: "sketch.toolRail.protein", id: "pdb" },
        // "More" is dead -- takes the active highlight, opens nothing. Hidden
        // rather than left as a second false-active button (Phase 10a).
    ];

    return (
        <div data-canvas-overlay="" className={"absolute " + (showRuler ? "left-6" : "left-3") + " top-1/2 transform -translate-y-1/2 flex z-40"}>
            {/* Sidebar column */}
            <div className="
                w-14
                bg-white/60 backdrop-blur-2xl
                border-y border-r border-gray-200/50
                rounded-xl
                shadow-[0_8px_30px_rgb(0,0,0,0.04)]
                flex flex-col items-center
                py-2 gap-5
            ">
                {sidebarItems.map((item, index) => {
                    const isPenActive = item.id === "pen" && selectedBrush?.variant === "pen";
                    const isActive = item.id === "pen" ? isPenActive : activePanel === item.id;
                    return (
                    <div
                        key={index}
                        className={`flex flex-col items-center justify-center cursor-pointer group w-full ${item.color || "text-gray-900"}`}
                        onClick={() => {
                            if (item.id === "pen") {
                                // Pen tool is a one-click toggle, not a panel -- mirrors the
                                // Brush tool's own selectedBrush activation, just without a
                                // config sub-panel (see CanvasArea's pen-tool handlers).
                                onSelectBrush(isPenActive ? null : { variant: "pen", strokeColor: "#334155", strokeWidth: 2, fill: "#c8c8e8" });
                                return;
                            }
                            handlePanelToggle(item.id);
                        }}
                    >
                        <div className={`p-2.5 rounded-xl transition-all duration-200 ease-out ${tw.groupHoverBgPrimary} ${tw.groupHoverTextSecondary} group-hover:scale-105 ${isActive ? `${tw.bgPrimary} ${tw.textSecondary} shadow-sm ring-1 ${tw.ringPrimary}` : 'hover:shadow-sm'}`}>
                            <item.icon
                                size={20}
                                strokeWidth={1.5}
                                className="transition-colors"
                            />
                        </div>
                        <span className={`text-[10px] font-medium text-gray-900 ${tw.groupHoverTextPrimary} transition-colors`}>
                            {item.labelKey ? t(item.labelKey) : item.label}
                        </span>
                    </div>
                    );
                })}
            </div>

            {/* Toolbar panel area */}
            {(iconPanelIds.includes(activePanel) || iconPanelIds.includes(closingPanel)) && (
                <IconsTemplatesPanel
                    isOpen={true}
                    isClosing={iconPanelIds.includes(closingPanel)}
                    onClose={() => closePanelWithAnimation(iconPanelIds.includes(activePanel) ? activePanel : closingPanel)}
                    onAddShape={onAddShape}
                    category={(iconPanelIds.includes(activePanel) ? activePanel : closingPanel) === "search" ? "icons" : (iconPanelIds.includes(activePanel) ? activePanel : closingPanel)}
                />
            )}
            <PdbPanel
                isOpen={activePanel === "pdb"}
                onClose={() => setActivePanel(null)}
                onAddShape={onAddShape}
            />
            
            {(activePanel === "brush" || closingPanel === "brush") && (
                <BrushPanel
                    isOpen={true}
                    isClosing={closingPanel === "brush"}
                    selectedBrush={selectedBrush}
                    onSelectBrush={onSelectBrush}
                    selectedBrushNodeId={selectedBrushNodeId}
                    onDeleteNode={onDeleteNode}
                    activeSlide={activeSlide}
                    onUpdateNodeProperties={onUpdateNodeProperties}
                    pinnedBrushIds={pinnedBrushIds}
                    onTogglePinnedBrush={onTogglePinnedBrush}
                    onClose={() => closePanelWithAnimation("brush")}
                />
            )}

            {(activePanel === "uploads" || closingPanel === "uploads") && (
                <UploadsPanel
                    isOpen={true}
                    isClosing={closingPanel === "uploads"}
                    onAddShape={onAddShape}
                    onClose={() => closePanelWithAnimation("uploads")}
                />
            )}

            {(activePanel === "graphs" || closingPanel === "graphs") && (
                <GraphsPanel
                    isOpen={true}
                    isClosing={closingPanel === "graphs"}
                    sketchId={sketchId}
                    onAddShape={onAddShape}
                    onClose={() => closePanelWithAnimation("graphs")}
                />
            )}

            {(activePanel === "text" || closingPanel === "text") && (
                <TextPanel
                    isOpen={true}
                    isClosing={closingPanel === "text"}
                    onAddText={(textShape) => {
                        onAddShape(textShape);
                        closePanelWithAnimation("text");
                    }}
                    onClose={() => closePanelWithAnimation("text")}
                />
            )}
        </div>
    );
};

export default Sidebar;
