import React, { useState, useRef, useEffect } from "react";
import {
    Type,
    AlignLeft,
    FileText,
    Image as ImageIcon,
    ArrowUpToLine,
    Subtitles,
    LayoutGrid,
    Space,
    PanelTop,
    Settings2
} from "lucide-react";
import { brand } from '@/theme/colors';
import { ColorPickerMenu, NumericInput } from '@/ui';
import RangeSlider from '@/ui/RangeSlider';
import CustomDropdown from '@/ui/CustomDropdown';
import { DPI } from '@/scisketch/engine/layoutEngine';
import { POSTER_THEMES } from './poster/posterReducer';


const POSTER_COMPONENT_MIME = "application/x-scisketch-component";

const PosterSideBar = ({ showRuler, onAddSection, onAddContent, activeSlide, selectedIds, onUpdateNodeProperties, onUpdatePosterSettings, onBulkUpdateNodes, onUpdatePosterTheme }) => {
    const [isGlobalSettingsOpen, setIsGlobalSettingsOpen] = useState(false);
    const selectedId = selectedIds?.[0]; 
    const selectedNode = selectedId ? activeSlide?.sceneGraph?.nodes[selectedId] : null;

    const isPosterComponent = selectedNode && 
        ['section', 'title', 'header', 'text', 'imageContainer', 'caption'].includes(selectedNode.subType);

    // Auto-toggle off global settings when a component is selected
    useEffect(() => {
        if (selectedIds && selectedIds.length > 0) {
            setIsGlobalSettingsOpen(false);
        }
    }, [selectedIds]);

    const updateProperty = (key, value) => {
        console.log("Key: ", key);
        console.log("Value: ", value);
        if (!selectedId) return;
        onUpdateNodeProperties(selectedId, { [key]: value });
    };


    return (
        <div className={`absolute ${showRuler ? "left-6" : "left-3"} top-20 bottom-50 flex z-40`}>
            {/* Sidebar expanded panel */}
            <div className="
                w-[220px]
                bg-white/95 backdrop-blur-3xl 
                border-y border-r border-gray-200/50 
                rounded-xl
                shadow-[0_8px_30px_rgb(0,0,0,0.06)] 
                flex flex-col
                overflow-hidden
            ">
                <div className="px-4 py-2 border-b border-gray-100 flex items-center justify-between text-gray-800">
                    <div className="flex items-center gap-2">
                        <LayoutGrid size={16} className="text-emerald-800" strokeWidth={2.5} />
                        <span className="font-bold text-[14px]">Poster</span>
                    </div>
                    <button 
                        onClick={() => setIsGlobalSettingsOpen(!isGlobalSettingsOpen)}
                        className={`p-1.5 rounded-md transition-colors ${isGlobalSettingsOpen ? 'bg-emerald-50 text-emerald-700' : 'hover:bg-gray-100 text-gray-500'}`}
                    >
                        <Settings2 size={16} strokeWidth={isGlobalSettingsOpen ? 2.5 : 2} />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto px-4 py-3 hide-scrollbar flex flex-col gap-5">
                    
                    {/* Layout Group */}
                    <div className="flex flex-col gap-2">
                        <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400 pl-1">Layout</span>
                        <div className="grid grid-cols-2 gap-2">
                            <ToolButton icon={PanelTop} label="Title" componentType="title" />
                            <ToolButton icon={AlignLeft} label="Section" componentType="section" />
                        </div>
                    </div>

                    {/* Content Group */}
                    <div className="flex flex-col gap-2">
                        <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400 pl-1">Content</span>
                        <div className="grid grid-cols-2 gap-2">
                            <ToolButton icon={ArrowUpToLine} label="Header" />
                            <ToolButton icon={FileText} label="Text" />
                            <ToolButton icon={ImageIcon} label="Image" />
                            <ToolButton icon={Subtitles} label="Caption" />
                        </div>
                    </div>

                </div>

                {isGlobalSettingsOpen ? (
                    <>
                        <div className="h-px bg-gray-200/50 w-full"></div>
                        <div className="px-4 py-4 flex flex-col gap-4 bg-gray-50/50">
                            <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400 mb-1">Poster Settings</span>
                            
                            <div className="flex flex-col gap-5">
                                {/* Color Theme */}
                                <div className="min-h-[32px] flex items-center">
                                    <CustomDropdown 
                                        label="Color Theme"
                                        horizontal={true}
                                        menuAlign="end"
                                        menuWidth={160}
                                        options={POSTER_THEMES.map(t => ({
                                            label: t.name,
                                            value: t.name,
                                            color: t.banner
                                        }))}
                                        value={activeSlide?.settings?.themeName || "Forest Green"}
                                        onChange={(v) => {
                                            const theme = POSTER_THEMES.find(t => t.name === v);
                                            onUpdatePosterTheme(theme);
                                        }}
                                    />
                                </div>
                                
                                {/* Section Margin (GAP) */}
                                <div className="min-h-[32px] flex items-center">
                                    <CustomDropdown 
                                        label="Section Margin"
                                        horizontal={true}
                                        menuAlign="end"
                                        options={[
                                            { label: "0\"", value: 0 },
                                            { label: "0.25\"", value: 0.25 * DPI },
                                            { label: "0.5\"", value: 0.5 * DPI },
                                            { label: "0.75\"", value: 0.75 * DPI },
                                            { label: "1\"", value: 1 * DPI },
                                            { label: "1.25\"", value: 1.25 * DPI }
                                        ]}
                                        value={activeSlide?.settings?.gap ?? (0.75 * DPI)}
                                        onChange={(v) => onUpdatePosterSettings({ gap: v })}
                                    />
                                </div>

                                {/* Content Margin (Bulk Apply) */}
                                <div className="min-h-[32px] flex items-center">
                                    <CustomDropdown 
                                        label="Content Margin"
                                        horizontal={true}
                                        menuAlign="end"
                                        options={[
                                            { label: "0\"", value: 0 },
                                            { label: "0.25\"", value: 0.25 * DPI },
                                            { label: "0.5\"", value: 0.5 * DPI },
                                            { label: "0.75\"", value: 0.75 * DPI },
                                            { label: "1\"", value: 1 * DPI },
                                            { label: "1.25\"", value: 1.25 * DPI }
                                        ]}
                                        value={activeSlide?.settings?.contentMargin ?? (0.75 * DPI)}
                                        onChange={(v) => {
                                            onUpdatePosterSettings({ contentMargin: v });
                                            onBulkUpdateNodes(['section', 'title'], { contentMargin: v });
                                        }}
                                    />
                                </div>

                                {/* Header Height */}
                                <div className="flex flex-col gap-2">
                                    <div className="flex items-center gap-3 min-h-[32px]">
                                        <span className="text-[11px] font-medium text-gray-600 w-[80px] whitespace-nowrap">Header Height</span>
                                        <div className="flex items-center gap-3 flex-1">
                                            <RangeSlider 
                                                min={0.5} max={5} step={0.1}
                                                value={(activeSlide?.settings?.headerHeight ?? (0.75 * DPI)) / DPI}
                                                onChange={(v) => onUpdatePosterSettings({ headerHeight: v * DPI })}
                                                className="flex-1"
                                            />
                                            <span className="text-[10px] text-gray-400 font-mono min-w-[32px] text-right">
                                                {((activeSlide?.settings?.headerHeight ?? (0.75 * DPI)) / DPI).toFixed(2)}"
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </>
                ) : isPosterComponent && (
                    <>
                        <div className="h-px bg-gray-200/50 w-full"></div>
                        <div className="px-4 py-4 flex flex-col gap-4 bg-gray-50/50">
                            <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400 mb-1">Component Settings</span>
                            
                            <div className="flex flex-col gap-5">
                                {/* Fill Color */}
                                <div className="flex items-center gap-3 min-h-[32px]">
                                    <span className="text-[11px] font-medium text-gray-600 w-[80px]">Fill Color</span>
                                    <div className="flex-1 flex justify-end">
                                        <PropertyColorPicker 
                                            color={selectedNode?.properties?.fillColor || (selectedNode.subType === 'title' ? brand.primary : '#ffffff')}
                                            onChange={(c) => updateProperty('fillColor', c)}
                                            showTransparentOption={true}
                                        />
                                    </div>
                                </div>

                                {/* Border Color */}
                                {selectedNode.subType !== 'title' && (
                                <div className="flex items-center gap-3 min-h-[32px]">
                                    <span className="text-[11px] font-medium text-gray-600 w-[80px]">Border Color</span>
                                    <div className="flex-1 flex justify-end">
                                        <PropertyColorPicker 
                                            color={selectedNode?.properties?.borderColor || brand.border}
                                            onChange={(c) => updateProperty('borderColor', c)}
                                            showTransparentOption={true}
                                        />
                                    </div>
                                </div>
                                )}

                                {/* Border Width */}
                                {selectedNode.subType !== 'title' && (
                                <div className="flex items-center gap-3 min-h-[32px]">
                                    <span className="text-[11px] font-medium text-gray-600 w-[80px] whitespace-nowrap">Border Width</span>
                                    <div className="flex items-center gap-3 flex-1">
                                        <RangeSlider 
                                            min={0} max={10} step={1}
                                            value={selectedNode?.properties?.borderWidth ?? 1}
                                            onChange={(v) => updateProperty('borderWidth', v)}
                                            className="flex-1"
                                        />
                                        <span className="text-[10px] text-gray-400 font-mono min-w-[8px] text-right">{selectedNode?.properties?.borderWidth ?? 1}</span>
                                    </div>
                                </div>
                                )}

                                {/* Content Margin */}
                                <div className="min-h-[32px] flex items-center">
                                    <CustomDropdown 
                                        label="Content Margin"
                                        horizontal={true}
                                        menuAlign="end"
                                        options={[
                                            { label: "0\"", value: 0 },
                                            { label: "0.25\"", value: 0.25 * DPI },
                                            { label: "0.5\"", value: 0.5 * DPI },
                                            { label: "0.75\"", value: 0.75 * DPI },
                                            { label: "1\"", value: 1 * DPI },
                                            { label: "1.25\"", value: 1.25 * DPI }
                                        ]}
                                        value={selectedNode?.properties?.contentMargin ?? (0 * DPI)}
                                        onChange={(v) => updateProperty('contentMargin', v)}
                                    />
                                </div>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};

function PropertyColorPicker({ color, onChange, showTransparentOption }) {
    const [open, setOpen] = useState(false);
    const triggerRef = useRef(null);
    
    // Check if transparent
    const isTrans = color === 'transparent' || !color;
    
    const bgStyle = isTrans ? { background: 'url(data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAIklEQVQIW2NkQAKrVq36zwjjgzhhYWGMYAEYB8RmROaABADeOQ8CXl/xfgAAAABJRU5ErkJggg==) repeat' } : { backgroundColor: color };

    return (
        <div className="relative">
            <button
                ref={triggerRef}
                onClick={() => setOpen(!open)}
                className="w-5 h-5 rounded hover:scale-110 transition-transform relative border border-gray-300 shadow-sm overflow-hidden"
                style={bgStyle}
                title="Change Color"
            >
                {isTrans && <div className="absolute top-1/2 left-0 right-0 h-[1.5px] bg-red-500 -rotate-45 -translate-y-1/2"></div>}
            </button>
            {open && (
                <ColorPickerMenu 
                    color={color}
                    onChange={onChange}
                    onClose={() => setOpen(false)}
                    position="bottom"
                    align="end"
                    showTransparentOption={showTransparentOption}
                    triggerRef={triggerRef}
                />
            )}
        </div>
    );
}

function ToolButton({ icon: Icon, label, componentType }) {
    const handleDragStart = (e) => {
        if (!componentType) return;

        const payload = JSON.stringify({
            kind: "poster-component",
            componentType,
        });

        e.dataTransfer.setData(POSTER_COMPONENT_MIME, payload);
        e.dataTransfer.setData("application/json", payload);
        e.dataTransfer.effectAllowed = "copy";
    };

    return (
        <button 
            onClick={(e) => e.preventDefault()}
            draggable={Boolean(componentType)}
            onDragStart={handleDragStart}
            className="
            flex flex-col items-center justify-center gap-1.5 p-3
            bg-[#F4F7F5] hover:bg-[#EAF1EC] 
            text-[#2A3F34] hover:text-[#18261F]
            rounded-lg transition-all w-full border border-gray-200/60 cursor-pointer
            hover:shadow-sm
        ">
            <Icon size={18} strokeWidth={2} />
            <span className="text-[10px] font-semibold">{label}</span>
        </button>
    );
}

export default PosterSideBar;
