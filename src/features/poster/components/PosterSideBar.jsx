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
    PanelBottom,
    PanelLeft,
    PanelRight,
    Settings2
} from "lucide-react";
import { brand } from '@/theme/colors';
import { ColorPickerMenu, NumericInput, Tooltip, AlignButton, RangeSlider, CustomDropdown } from '@/components/ui';
import { DPI, POSTER_THEMES } from '@/features/poster';
import TextSettings from './TextSettings';
import { useI18n } from '@/features/i18n';


const POSTER_COMPONENT_MIME = "application/x-scisketch-component";

const PosterSideBar = ({ showRuler, onAddSection, onAddContent, activeSlide, selectedIds, onUpdateNodeProperties, onUpdatePosterSettings, onBulkUpdateNodes, onUpdatePosterTheme, onDeleteNode, onAdjustingStateChange, onChangeImage }) => {
    const { t } = useI18n();
    const [isGlobalSettingsOpen, setIsGlobalSettingsOpen] = useState(false);
    const [showFineTune, setShowFineTune] = useState(false);
    const [activeTuneSide, setActiveTuneSide] = useState("top");
    const [showFineTuneHeader, setShowFineTuneHeader] = useState(false);
    const [activeTuneSideHeader, setActiveTuneSideHeader] = useState("top");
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
        onUpdateNodeProperties(selectedId, { [key]: value });
    };

    const toggleBorderEdge = (edge) => {
        const currentEdges = selectedNode.properties?.borderEdges || ['top', 'bottom', 'left', 'right'];
        let newEdges;
        if (currentEdges.includes(edge)) {
            newEdges = currentEdges.filter(e => e !== edge);
        } else {
            newEdges = [...currentEdges, edge];
        }
        updateProperty('borderEdges', newEdges);
    };


    const findParentNode = (childId) => {
        if (!childId || !activeSlide?.sceneGraph) return null;
        const nodes = activeSlide.sceneGraph.nodes;
        for (const id in nodes) {
            if (nodes[id].children?.includes(childId)) {
                return nodes[id];
            }
        }
        return null;
    };

    const parentNode = selectedNode?.subType === 'header' ? findParentNode(selectedId) : null;

    return (
        <div className={`absolute ${showRuler ? "left-6" : "left-3"} top-20 flex z-40`} style={{ maxHeight: 'calc(100vh - 160px)' }}>
            <style>{`
              .custom-scrollbar::-webkit-scrollbar {
                width: 4px;
              }
              .custom-scrollbar::-webkit-scrollbar-track {
                background: transparent;
                margin: 4px 0;
              }
              .custom-scrollbar::-webkit-scrollbar-thumb {
                background: ${brand.border};
                border-radius: 4px;
              }
              .custom-scrollbar::-webkit-scrollbar-thumb:hover {
                background: ${brand.primary};
              }
            `}</style>
            {/* Sidebar expanded panel */}
            <div className="
                w-[220px]
                bg-white/95 backdrop-blur-3xl 
                border-y border-r border-gray-200/50 
                rounded-xl
                shadow-[0_8px_30px_rgb(0,0,0,0.06)] 
                flex flex-col
                overflow-hidden
                max-h-full
            ">
                <div className="px-4 py-2 border-b border-gray-100 flex items-center justify-between text-gray-800">
                    <div className="flex items-center gap-2">
                        <LayoutGrid size={16} className="text-emerald-800" strokeWidth={2.5} />
                        <span className="font-bold text-[14px]">{t('poster.sideBar.title')}</span>
                    </div>

                    <button 
                        onClick={() => setIsGlobalSettingsOpen(!isGlobalSettingsOpen)}
                        className={`p-1.5 rounded-md transition-colors ${isGlobalSettingsOpen ? 'bg-emerald-50 text-emerald-700' : 'hover:bg-gray-100 text-gray-500'}`}
                    >
                        <Settings2 size={16} strokeWidth={isGlobalSettingsOpen ? 2.5 : 2} />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto custom-scrollbar flex flex-col">
                    
                    {isGlobalSettingsOpen ? (
                        <div className="px-4 py-4 flex flex-col gap-4">
                            <span className="text-[12px] font-bold text-gray-800 mb-1">{t('poster.sideBar.posterSettings')}</span>

                            <div className="flex flex-col gap-5">
                                {/* Color Theme */}
                                <div className="min-h-[32px] flex items-center">
                                    <CustomDropdown
                                        label={t('poster.sideBar.colorTheme')}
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
                                        label={t('poster.sideBar.sectionMargin')}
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
                                        label={t('poster.sideBar.contentMargin')}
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
                                        <span className="text-[11px] font-medium text-gray-600 w-[90px] whitespace-nowrap">{t('poster.sideBar.headerHeight')}</span>
                                        <div className="flex items-center gap-3 flex-1">
                                            <RangeSlider 
                                                min={0.5} max={5} step={0.1}
                                                value={(activeSlide?.settings?.headerHeight ?? (0.75 * DPI)) / DPI}
                                                onChange={(v) => {
                                                    const newHeight = v * DPI;
                                                    onUpdatePosterSettings({ headerHeight: newHeight });
                                                    onBulkUpdateNodes(['section', 'title'], { headerHeight: newHeight });
                                                }}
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
                    ) : isPosterComponent ? (
                        <div className="px-4 py-4 flex flex-col gap-5 overflow-y-auto custom-scrollbar">
                            <div className="flex items-center justify-between mb-0">
                                <span className="text-[16px] font-bold text-gray-800 capitalize">
                                    {selectedNode.subType === 'imageContainer' ? t('poster.contentMenu.image') : selectedNode.subType}
                                </span>
                                <button
                                    onClick={() => onDeleteNode(selectedId)}
                                    className="text-[12px] font-medium text-red-500 hover:text-red-600 transition-colors"
                                >
                                    {t('common.delete')}
                                </button>
                            </div>

                            <div className="h-px bg-gray-100 w-full -mt-2"></div>

                            {/* Style Group */}
                            <div className="flex flex-col gap-4">
                                <span className="text-[12px] font-bold text-gray-800">{t('poster.sideBar.style')}</span>
                                
                                <div className="flex flex-col gap-4">
                                    {/* Header Specific Style (Background and Height) */}
                                    {selectedNode.subType === 'header' && parentNode && (
                                        <>
                                            <div className="flex items-center gap-3">
                                                <span className="text-[11px] font-medium text-gray-600 w-[90px]">{t('poster.sideBar.fillColor')}</span>
                                                <div className="flex-1 flex justify-end">
                                                    <PropertyColorPicker
                                                        color={parentNode?.properties?.headerColor || brand.primary}
                                                        onChange={(c) => onUpdateNodeProperties(parentNode.id, { headerColor: c })}
                                                        showTransparentOption={true}
                                                    />
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-3">
                                                <span className="text-[11px] font-medium text-gray-600 w-[90px]">{t('poster.sideBar.height')}</span>
                                                <div className="flex-1 flex justify-end">
                                                    <NumericInput 
                                                        value={(parentNode?.properties?.headerHeight ?? (0.75 * DPI)) / DPI}
                                                        onChange={(v) => onUpdateNodeProperties(parentNode.id, { headerHeight: v * DPI })}
                                                        min={0.5}
                                                        max={10}
                                                        step={0.1}
                                                    />
                                                </div>
                                            </div>
                                        </>
                                    )}

                                    {/* Fill Color / Background Color for sections, titles, and text nodes */}
                                    {['section', 'title', 'text', 'caption', 'imageContainer'].includes(selectedNode.subType) && (
                                        <div className="flex items-center gap-3">
                                            <span className="text-[11px] font-medium text-gray-600 w-[90px]">
                                                {['section', 'text', 'caption'].includes(selectedNode.subType) ? t('poster.sideBar.background') : t('poster.sideBar.fillColor')}
                                            </span>
                                            <div className="flex-1 flex justify-end">
                                                <PropertyColorPicker 
                                                    color={
                                                        selectedNode.subType === 'text' || selectedNode.subType === 'caption'
                                                            ? (selectedNode?.properties?.backgroundFill || 'transparent')
                                                            : (selectedNode?.properties?.fillColor || (selectedNode.subType === 'section' ? '#FFFFFF' : (selectedNode.subType === 'imageContainer' ? 'transparent' : brand.primary)))
                                                    }
                                                    onChange={(c) => updateProperty(
                                                        selectedNode.subType === 'text' || selectedNode.subType === 'caption' ? 'backgroundFill' : 'fillColor', 
                                                        c
                                                    )}
                                                    showTransparentOption={true}
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {/* Margin/Gap (for sections/titles) */}
                                    {['section', 'title'].includes(selectedNode.subType) && (
                                        <div className="flex flex-col gap-4">
                                            <div className="min-h-[32px] flex items-center">
                                                <CustomDropdown
                                                    label={t('poster.sideBar.contentMargin')}
                                                    horizontal={true}
                                                    labelWidth={90}
                                                    menuAlign="end"
                                                    options={[
                                                        { label: "0\"", value: 0 },
                                                        { label: "0.25\"", value: 0.25 * DPI },
                                                        { label: "0.5\"", value: 0.5 * DPI },
                                                        { label: "0.75\"", value: 0.75 * DPI },
                                                        { label: "1\"", value: 1 * DPI },
                                                        { label: "1.25\"", value: 1.25 * DPI }
                                                    ]}
                                                    value={selectedNode?.properties?.contentMargin ?? activeSlide?.settings?.contentMargin ?? (0.75 * DPI)}
                                                    onChange={(v) => updateProperty('contentMargin', v)}
                                                />
                                            </div>
                                            <div className="min-h-[32px] flex items-center">
                                                <CustomDropdown
                                                    label={t('poster.sideBar.sectionGap')}
                                                    horizontal={true}
                                                    labelWidth={90}
                                                    menuAlign="end"
                                                    options={[
                                                        { label: t('poster.sideBar.global'), value: undefined },
                                                        { label: "0\"", value: 0 },
                                                        { label: "0.1\"", value: 0.1 * DPI },
                                                        { label: "0.25\"", value: 0.25 * DPI },
                                                        { label: "0.5\"", value: 0.5 * DPI },
                                                        { label: "0.75\"", value: 0.75 * DPI },
                                                        { label: "1\"", value: 1 * DPI }
                                                    ]}
                                                    value={selectedNode?.properties?.sectionGap}
                                                    onChange={(v) => updateProperty('sectionGap', v)}
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {/* Image Node Specific Controls */}
                                    {selectedNode.subType === 'imageContainer' && (
                                        <>
                                            <div className="flex items-center gap-3">
                                                <span className="text-[11px] font-medium text-gray-600 w-[90px]">{t('poster.contentMenu.image')}</span>
                                                <div className="flex-1 flex justify-end">
                                                    <button 
                                                        onClick={(e) => {
                                                            // Same three-way menu as clicking the empty frame; only if the canvas
                                                            // cannot open it (frame not drawn yet) fall back to the plain file chooser.
                                                            const rect = e.currentTarget.getBoundingClientRect();
                                                            const opened = onChangeImage?.(selectedNode.id, { x: rect.left + rect.width / 2, y: rect.bottom });
                                                            if (opened) return;
                                                            const input = document.createElement('input');
                                                            input.type = 'file';
                                                            input.accept = 'image/*';
                                                            input.onchange = (ev) => {
                                                                const file = ev.target.files[0];
                                                                if (file) {
                                                                    const reader = new FileReader();
                                                                    reader.onload = (re) => {
                                                                        updateProperty('url', re.target.result);
                                                                    };
                                                                    reader.readAsDataURL(file);
                                                                }
                                                            };
                                                            input.click();
                                                        }}
                                                        className="px-3 py-1 bg-[#F4F7F5] hover:bg-[#EAF1EC] text-[#2A3F34] text-[11px] font-semibold rounded-md transition-all border border-gray-200/60 shadow-sm"
                                                    >
                                                        {selectedNode.properties?.url ? t('poster.sideBar.changeImage') : t('poster.sideBar.addImage')}
                                                    </button>
                                                </div>
                                            </div>
                                            
                                            {selectedNode.properties?.url && (
                                                <>
                                                    <div className="min-h-[32px] flex items-center">
                                                        <CustomDropdown
                                                            label={t('poster.sideBar.fit')}
                                                            horizontal={true}
                                                            labelWidth={90}
                                                            menuAlign="end"
                                                            options={[
                                                                { label: t('poster.sideBar.fitFill'), value: "fill" },
                                                                { label: t('poster.sideBar.fitContain'), value: "contain" },
                                                                { label: t('poster.sideBar.fitCover'), value: "cover" }
                                                            ]}
                                                            value={selectedNode?.properties?.objectFit || "fill"}
                                                            onChange={(v) => updateProperty('objectFit', v)}
                                                        />
                                                    </div>

                                                    <div className="flex flex-col gap-4">
                                                        <div className="flex items-center gap-3 min-h-[32px]">
                                                            <span className="text-[11px] font-medium text-gray-600 w-[90px] whitespace-nowrap">{t('poster.sideBar.imageSize')}</span>
                                                            <div className="flex items-center gap-3 flex-1">
                                                                <RangeSlider 
                                                                    min={0.1} max={5} step={0.1}
                                                                    value={selectedNode?.properties?.imageScale || 1}
                                                                    onChange={(v) => updateProperty('imageScale', v)}
                                                                    className="flex-1"
                                                                />
                                                                <span className="text-[10px] text-gray-400 font-mono min-w-[24px] text-right">
                                                                    {(selectedNode?.properties?.imageScale || 1).toFixed(1)}x
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="flex flex-col gap-4">
                                                        <div className="flex items-center gap-3 min-h-[32px]">
                                                            <span className="text-[11px] font-medium text-gray-600 w-[90px] whitespace-nowrap">{t('poster.sideBar.offsetX')}</span>
                                                            <div className="flex items-center gap-3 flex-1">
                                                                <RangeSlider 
                                                                    min={-500} max={500} step={1}
                                                                    value={selectedNode?.properties?.imageOffsetX || 0}
                                                                    onChange={(v) => updateProperty('imageOffsetX', v)}
                                                                    className="flex-1"
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="flex flex-col gap-4">
                                                        <div className="flex items-center gap-3 min-h-[32px]">
                                                            <span className="text-[11px] font-medium text-gray-600 w-[90px] whitespace-nowrap">{t('poster.sideBar.offsetY')}</span>
                                                            <div className="flex items-center gap-3 flex-1">
                                                                <RangeSlider 
                                                                    min={-500} max={500} step={1}
                                                                    value={selectedNode?.properties?.imageOffsetY || 0}
                                                                    onChange={(v) => updateProperty('imageOffsetY', v)}
                                                                    className="flex-1"
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>
                                                </>
                                            )}
                                        </>
                                    )}
                                </div>
                            </div>

                            {/* Text Settings */}
                            {['header', 'text', 'caption'].includes(selectedNode.subType) && (
                                <TextSettings 
                                    properties={selectedNode.properties}
                                    onUpdate={(props) => onUpdateNodeProperties(selectedId, props)}
                                />
                            )}

                            {/* Border (for sections and titles) */}
                            {['section', 'title'].includes(selectedNode.subType) && (
                                <div className="flex flex-col gap-4">
                                    <span className="text-[12px] font-bold text-gray-800">{t('poster.sideBar.border')}</span>
                                    <div className="flex flex-col gap-4">
                                        <div className="flex items-center gap-3">
                                            <span className="text-[11px] font-medium text-gray-600 w-[60px]">{t('poster.sideBar.position')}</span>
                                            <div className="flex-1 flex bg-gray-100/50 p-0.5 rounded-lg">
                                                <AlignButton
                                                    icon={PanelTop}
                                                    active={(selectedNode.properties?.borderEdges || ['top', 'bottom', 'left', 'right']).includes('top')} 
                                                    onClick={() => toggleBorderEdge('top')} 
                                                />
                                                <AlignButton 
                                                    icon={PanelBottom} 
                                                    active={(selectedNode.properties?.borderEdges || ['top', 'bottom', 'left', 'right']).includes('bottom')} 
                                                    onClick={() => toggleBorderEdge('bottom')} 
                                                />
                                                <AlignButton 
                                                    icon={PanelLeft} 
                                                    active={(selectedNode.properties?.borderEdges || ['top', 'bottom', 'left', 'right']).includes('left')} 
                                                    onClick={() => toggleBorderEdge('left')} 
                                                />
                                                <AlignButton 
                                                    icon={PanelRight} 
                                                    active={(selectedNode.properties?.borderEdges || ['top', 'bottom', 'left', 'right']).includes('right')} 
                                                    onClick={() => toggleBorderEdge('right')} 
                                                />
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <span className="text-[11px] font-medium text-gray-600 w-[90px]">{t('poster.textSettings.color')}</span>
                                            <div className="flex-1 flex justify-end">
                                                <PropertyColorPicker
                                                    color={selectedNode?.properties?.borderColor || brand.border}
                                                    onChange={(c) => updateProperty('borderColor', c)}
                                                    showTransparentOption={true}
                                                />
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <span className="text-[11px] font-medium text-gray-600 w-[90px]">{t('poster.sideBar.width')}</span>
                                            <div className="flex-1 flex items-center gap-4">
                                                <RangeSlider
                                                    min={0} max={10} step={1}
                                                    value={selectedNode?.properties?.borderWidth ?? 1}
                                                    onChange={(v) => updateProperty('borderWidth', v)}
                                                    className="flex-1"
                                                />
                                                <span className="text-[10px] text-gray-400 font-mono min-w-[8px] text-right">{selectedNode?.properties?.borderWidth ?? 1}</span>
                                            </div>
                                        </div>

                                        {/* Fine-tuning for each side */}
                                        <div className="flex flex-col gap-4 mt-1 pt-2 border-t border-gray-50">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{t('poster.sideBar.fineTuneEdges')}</span>
                                                <button
                                                    onClick={() => setShowFineTune(!showFineTune)}
                                                    className="text-[10px] text-emerald-600 font-bold hover:underline"
                                                >
                                                    {showFineTune ? t('poster.sideBar.hide') : t('poster.sideBar.show')}
                                                </button>
                                            </div>
                                            {showFineTune && (
                                                <div className="flex flex-col gap-4 pl-1">
                                                    <div className="min-h-[28px] flex items-center">
                                                        <CustomDropdown
                                                            label={t('poster.sideBar.side')}
                                                            horizontal={true}
                                                            labelWidth={90}
                                                            menuAlign="end"
                                                            options={[
                                                                { label: t('poster.textSettings.top'), value: "top" },
                                                                { label: t('poster.textSettings.bottom'), value: "bottom" },
                                                                { label: t('poster.textSettings.left'), value: "left" },
                                                                { label: t('poster.textSettings.right'), value: "right" }
                                                            ]}
                                                            value={activeTuneSide}
                                                            onChange={setActiveTuneSide}
                                                        />
                                                    </div>
                                                    <div className="flex flex-col gap-4">
                                                        <div className="flex items-center gap-3">
                                                            <span className="text-[10px] text-gray-500 font-medium w-[90px]">{t('poster.sideBar.insetStart')}</span>
                                                            <div className="flex-1 flex items-center gap-3">
                                                                <RangeSlider 
                                                                    min={-100} max={100} step={1}
                                                                    value={selectedNode.properties?.[`border${activeTuneSide.charAt(0).toUpperCase() + activeTuneSide.slice(1)}InsetStart`] ?? 0}
                                                                    onChange={(v) => updateProperty(`border${activeTuneSide.charAt(0).toUpperCase() + activeTuneSide.slice(1)}InsetStart`, v)}
                                                                    onStart={() => onAdjustingStateChange?.(true)}
                                                                    onEnd={() => onAdjustingStateChange?.(false)}
                                                                    className="flex-1"
                                                                />
                                                                <span className="text-[10px] text-gray-400 font-mono min-w-[24px] text-right">
                                                                    {selectedNode.properties?.[`border${activeTuneSide.charAt(0).toUpperCase() + activeTuneSide.slice(1)}InsetStart`] ?? 0}%
                                                                </span>
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-3">
                                                            <span className="text-[10px] text-gray-500 font-medium w-[90px]">{t('poster.sideBar.insetEnd')}</span>
                                                            <div className="flex-1 flex items-center gap-3">
                                                                <RangeSlider
                                                                    min={-100} max={100} step={1}
                                                                    value={selectedNode.properties?.[`border${activeTuneSide.charAt(0).toUpperCase() + activeTuneSide.slice(1)}InsetEnd`] ?? 0}
                                                                    onChange={(v) => updateProperty(`border${activeTuneSide.charAt(0).toUpperCase() + activeTuneSide.slice(1)}InsetEnd`, v)}
                                                                    onStart={() => onAdjustingStateChange?.(true)}
                                                                    onEnd={() => onAdjustingStateChange?.(false)}
                                                                    className="flex-1"
                                                                />
                                                                <span className="text-[10px] text-gray-400 font-mono min-w-[24px] text-right">
                                                                    {selectedNode.properties?.[`border${activeTuneSide.charAt(0).toUpperCase() + activeTuneSide.slice(1)}InsetEnd`] ?? 0}%
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Border (for header - updating parent section) */}
                            {selectedNode.subType === 'header' && parentNode && (
                                <div className="flex flex-col gap-4">
                                    <span className="text-[12px] font-bold text-gray-800">{t('poster.sideBar.border')}</span>
                                    <div className="flex flex-col gap-4">
                                        <div className="flex items-center gap-3">
                                            <span className="text-[11px] font-medium text-gray-600 w-[60px]">{t('poster.sideBar.position')}</span>
                                            <div className="flex-1 flex bg-gray-100/50 p-0.5 rounded-lg">
                                                <AlignButton 
                                                    icon={PanelTop} 
                                                    active={(parentNode.properties?.headerBorderEdges || ['top', 'bottom', 'left', 'right']).includes('top')} 
                                                    onClick={() => {
                                                        const current = parentNode.properties?.headerBorderEdges || ['top', 'bottom', 'left', 'right'];
                                                        onUpdateNodeProperties(parentNode.id, { headerBorderEdges: current.includes('top') ? current.filter(e => e !== 'top') : [...current, 'top'] });
                                                    }} 
                                                />
                                                <AlignButton 
                                                    icon={PanelBottom} 
                                                    active={(parentNode.properties?.headerBorderEdges || ['top', 'bottom', 'left', 'right']).includes('bottom')} 
                                                    onClick={() => {
                                                        const current = parentNode.properties?.headerBorderEdges || ['top', 'bottom', 'left', 'right'];
                                                        onUpdateNodeProperties(parentNode.id, { headerBorderEdges: current.includes('bottom') ? current.filter(e => e !== 'bottom') : [...current, 'bottom'] });
                                                    }} 
                                                />
                                                <AlignButton 
                                                    icon={PanelLeft} 
                                                    active={(parentNode.properties?.headerBorderEdges || ['top', 'bottom', 'left', 'right']).includes('left')} 
                                                    onClick={() => {
                                                        const current = parentNode.properties?.headerBorderEdges || ['top', 'bottom', 'left', 'right'];
                                                        onUpdateNodeProperties(parentNode.id, { headerBorderEdges: current.includes('left') ? current.filter(e => e !== 'left') : [...current, 'left'] });
                                                    }} 
                                                />
                                                <AlignButton 
                                                    icon={PanelRight} 
                                                    active={(parentNode.properties?.headerBorderEdges || ['top', 'bottom', 'left', 'right']).includes('right')} 
                                                    onClick={() => {
                                                        const current = parentNode.properties?.headerBorderEdges || ['top', 'bottom', 'left', 'right'];
                                                        onUpdateNodeProperties(parentNode.id, { headerBorderEdges: current.includes('right') ? current.filter(e => e !== 'right') : [...current, 'right'] });
                                                    }} 
                                                />
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <span className="text-[11px] font-medium text-gray-600 w-[90px]">{t('poster.textSettings.color')}</span>
                                            <div className="flex-1 flex justify-end">
                                                <PropertyColorPicker
                                                    color={parentNode.properties?.headerBorderColor || 'transparent'}
                                                    onChange={(c) => onUpdateNodeProperties(parentNode.id, { headerBorderColor: c })}
                                                    showTransparentOption={true}
                                                />
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <span className="text-[11px] font-medium text-gray-600 w-[90px]">{t('poster.sideBar.width')}</span>
                                            <div className="flex-1 flex items-center gap-4">
                                                <RangeSlider 
                                                    min={0} max={10} step={1}
                                                    value={parentNode.properties?.headerBorderWidth ?? 1}
                                                    onChange={(v) => onUpdateNodeProperties(parentNode.id, { headerBorderWidth: v })}
                                                    className="flex-1"
                                                />
                                                <span className="text-[10px] text-gray-400 font-mono min-w-[8px] text-right">{parentNode.properties?.headerBorderWidth ?? 1}</span>
                                            </div>
                                        </div>

                                        {/* Fine-tuning for header side */}
                                        <div className="flex flex-col gap-4 mt-1 pt-2 border-t border-gray-50">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{t('poster.sideBar.fineTuneEdges')}</span>
                                                <button
                                                    onClick={() => setShowFineTuneHeader(!showFineTuneHeader)}
                                                    className="text-[10px] text-emerald-600 font-bold hover:underline"
                                                >
                                                    {showFineTuneHeader ? t('poster.sideBar.hide') : t('poster.sideBar.show')}
                                                </button>
                                            </div>
                                            {showFineTuneHeader && (
                                                <div className="flex flex-col gap-4 pl-1">
                                                    <div className="min-h-[28px] flex items-center">
                                                        <CustomDropdown
                                                            label={t('poster.sideBar.side')}
                                                            horizontal={true}
                                                            labelWidth={90}
                                                            menuAlign="end"
                                                            options={[
                                                                { label: t('poster.textSettings.top'), value: "top" },
                                                                { label: t('poster.textSettings.bottom'), value: "bottom" },
                                                                { label: t('poster.textSettings.left'), value: "left" },
                                                                { label: t('poster.textSettings.right'), value: "right" }
                                                            ]}
                                                            value={activeTuneSideHeader}
                                                            onChange={setActiveTuneSideHeader}
                                                        />
                                                    </div>
                                                    <div className="flex flex-col gap-4">
                                                        <div className="flex items-center gap-3">
                                                            <span className="text-[10px] text-gray-500 font-medium w-[90px]">{t('poster.sideBar.insetStart')}</span>
                                                            <div className="flex-1 flex items-center gap-3">
                                                                <RangeSlider 
                                                                    min={-100} max={100} step={1}
                                                                    value={parentNode.properties?.[`headerBorder${activeTuneSideHeader.charAt(0).toUpperCase() + activeTuneSideHeader.slice(1)}InsetStart`] ?? 0}
                                                                    onChange={(v) => onUpdateNodeProperties(parentNode.id, { [`headerBorder${activeTuneSideHeader.charAt(0).toUpperCase() + activeTuneSideHeader.slice(1)}InsetStart`]: v })}
                                                                    onStart={() => onAdjustingStateChange?.(true)}
                                                                    onEnd={() => onAdjustingStateChange?.(false)}
                                                                    className="flex-1"
                                                                />
                                                                <span className="text-[10px] text-gray-400 font-mono min-w-[24px] text-right">
                                                                    {parentNode.properties?.[`headerBorder${activeTuneSideHeader.charAt(0).toUpperCase() + activeTuneSideHeader.slice(1)}InsetStart`] ?? 0}%
                                                                </span>
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-3">
                                                            <span className="text-[10px] text-gray-500 font-medium w-[90px]">{t('poster.sideBar.insetEnd')}</span>
                                                            <div className="flex-1 flex items-center gap-3">
                                                                <RangeSlider
                                                                    min={-100} max={100} step={1}
                                                                    value={parentNode.properties?.[`headerBorder${activeTuneSideHeader.charAt(0).toUpperCase() + activeTuneSideHeader.slice(1)}InsetEnd`] ?? 0}
                                                                    onChange={(v) => onUpdateNodeProperties(parentNode.id, { [`headerBorder${activeTuneSideHeader.charAt(0).toUpperCase() + activeTuneSideHeader.slice(1)}InsetEnd`]: v })}
                                                                    onStart={() => onAdjustingStateChange?.(true)}
                                                                    onEnd={() => onAdjustingStateChange?.(false)}
                                                                    className="flex-1"
                                                                />
                                                                <span className="text-[10px] text-gray-400 font-mono min-w-[24px] text-right">
                                                                    {parentNode.properties?.[`headerBorder${activeTuneSideHeader.charAt(0).toUpperCase() + activeTuneSideHeader.slice(1)}InsetEnd`] ?? 0}%
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="px-4 py-3 flex flex-col gap-5">
                            {/* Layout Group */}
                            <div className="flex flex-col gap-2">
                                <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400 pl-1">{t('poster.sideBar.layout')}</span>
                                <div className="grid grid-cols-2 gap-2">
                                    <ToolButton icon={PanelTop} label={t('poster.contentMenu.title')} componentType="title" />
                                    <ToolButton icon={AlignLeft} label={t('poster.contentMenu.section')} componentType="section" />
                                </div>
                            </div>

                            {/* Content Group */}
                            <div className="flex flex-col gap-2">
                                <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400 pl-1">{t('poster.sideBar.content')}</span>
                                <div className="grid grid-cols-2 gap-2">
                                    <ToolButton icon={ArrowUpToLine} label={t('poster.contentMenu.header')} componentType="header" />
                                    <ToolButton icon={FileText} label={t('poster.contentMenu.text')} componentType="text" />
                                    <ToolButton icon={ImageIcon} label={t('poster.contentMenu.image')} componentType="imageContainer" />
                                    <ToolButton icon={Subtitles} label={t('poster.sideBar.caption')} componentType="caption" />
                                </div>
                            </div>
                        </div>
                    )}

                </div>
            </div>
        </div>
    );
};

function PropertyColorPicker({ color, onChange, showTransparentOption }) {
    const [open, setOpen] = useState(false);
    const triggerRef = useRef(null);
    const bgStyle = { backgroundColor: color === 'transparent' ? 'white' : (color || brand.primary) };

    return (
        <div className="relative">
            <button
                ref={triggerRef}
                onClick={() => setOpen(!open)}
                className="w-5 h-5 rounded hover:scale-110 transition-transform relative border border-gray-300 shadow-sm overflow-hidden flex items-center justify-center"
                style={bgStyle}
            >
                {color === 'transparent' && (
                    <div className="w-full h-full flex items-center justify-center">
                        <div className="w-[1px] h-full bg-red-500 rotate-45 transform" />
                    </div>
                )}
            </button>
            {open && (
                <ColorPickerMenu 
                    color={color}
                    onChange={onChange}
                    onClose={() => setOpen(false)}
                    position="bottom"
                    align="end"
                    triggerRef={triggerRef}
                    showTransparentOption={showTransparentOption}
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
        // Also encode the componentType into the MIME type list — this is readable during dragover
        // (unlike getData which is security-locked until drop)
        e.dataTransfer.setData(`application/x-scisketch-type-${componentType.toLowerCase()}`, "1");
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
