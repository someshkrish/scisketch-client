import React, { useMemo, useState } from 'react';
import { Search, X, Star } from 'lucide-react';
import { BiologicalBrushes } from '@/utils/brushUtils';

const svgContext = require.context('./Assets/Assets', true, /\.svg$/);
const allSvgs = {};
svgContext.keys().forEach((key) => {
    allSvgs[key] = svgContext(key);
});

export const BrushPanel = ({ 
    isOpen, 
    isClosing = false, 
    selectedBrush, 
    onSelectBrush, 
    selectedBrushNodeId, 
    onDeleteNode, 
    onClose,
    activeSlide,
    onUpdateNodeProperties
}) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [activeTab, setActiveTab] = useState('All');

    // Retrieve active properties for selected repeating-brush stroke on the canvas
    const selectedNode = activeSlide?.sceneGraph?.nodes?.[selectedBrushNodeId];
    const isNodeSelected = !!selectedNode;
    const nodeProps = selectedNode?.properties || {};

    const handleUpdateNodeProp = (key, value) => {
        if (selectedBrushNodeId && onUpdateNodeProperties) {
            onUpdateNodeProperties(selectedBrushNodeId, { [key]: value });
        }
    };

    const getBrushIconSrc = (searchName) => {
        for (const [key, value] of Object.entries(allSvgs)) {
            if (key.includes(searchName)) {
                return value;
            }
        }
        return null;
    };

    const quickTabs = ['All', 'Fibers', 'Cells', 'DNA'];
    const inferCategory = (brush) => {
        const n = brush.name.toLowerCase();
        if (n.includes('dna')) return 'DNA';
        if (n.includes('cell') || n.includes('tissue')) return 'Cells';
        return 'Fibers';
    };

    const filteredBrushes = useMemo(() => {
        return BiologicalBrushes.filter((brush) => {
            const category = inferCategory(brush);
            const tabMatch = activeTab === 'All' || category === activeTab;
            const searchMatch = !searchTerm || brush.name.toLowerCase().includes(searchTerm.toLowerCase());
            return tabMatch && searchMatch;
        });
    }, [activeTab, searchTerm]);

    if (!isOpen) return null;

    return (
        <>
        <div className={`${isClosing ? 'panel-pop-out pointer-events-none' : 'panel-pop-in'} absolute left-20 top-1/2 z-30 flex h-auto max-h-[80vh] w-80 -translate-y-1/2 flex-col overflow-y-auto rounded-xl border border-gray-200 bg-white/95 shadow-xl backdrop-blur-xl`}>
            <div className="panel-section panel-delay-1 flex items-center justify-between border-b border-gray-200 p-3">
                <h2 className="text-sm font-semibold text-gray-900">Biological Brushes</h2>
                <button
                    onClick={onClose}
                    className="rounded p-1 text-gray-500 transition-colors hover:bg-gray-100"
                >
                    <X size={18} />
                </button>
            </div>

            <div className="panel-section panel-delay-2 border-b border-gray-200 p-3">
                <div className="relative">
                    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                        type="text"
                        placeholder="Search brushes..."
                        className="w-full rounded-md border border-gray-200 py-1.5 pl-9 pr-3 text-sm text-gray-700 outline-none focus:border-emerald-300 focus:ring-2 focus:ring-emerald-100"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
            </div>

            <div className="panel-section panel-delay-3 brush-scrollbar border-b border-gray-200 p-3">
                <div className="flex items-center gap-2 overflow-x-auto">
                    <button className="rounded p-1.5 text-gray-400 transition-colors hover:text-gray-600">
                        <Star size={15} />
                    </button>
                    {quickTabs.map((tab) => (
                        <button
                            key={tab}
                            onClick={() => setActiveTab(tab)}
                            className={`whitespace-nowrap rounded-md border px-3 py-1 text-xs font-medium ${activeTab === tab ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-transparent text-gray-600 hover:bg-gray-100'}`}
                        >
                            {tab}
                        </button>
                    ))}
                </div>
            </div>

            <div className="panel-section panel-delay-4 brush-scrollbar flex-1 overflow-y-auto bg-gray-50/40 p-3">
                <div className="grid grid-cols-3 gap-2">
                    {filteredBrushes.map((brush) => {
                        const iconSrc = getBrushIconSrc(brush.iconSearch);
                        const isSelected = selectedBrush?.id === brush.id;
                        const category = inferCategory(brush);

                        return (
                            <button
                                key={brush.id}
                                title={`${brush.name} (${category})`}
                                className={`group relative aspect-square rounded-md border bg-white p-2 transition-all duration-150 ${
                                    isSelected
                                        ? 'border-emerald-700 shadow-sm ring-1 ring-emerald-500/40'
                                        : 'border-gray-200 hover:border-emerald-400 hover:shadow-md'
                                }`}
                                onClick={() => {
                                    if (selectedBrushNodeId && onUpdateNodeProperties) {
                                        onUpdateNodeProperties(selectedBrushNodeId, {
                                            iconUrl: iconSrc,
                                            iconWidth: brush.iconWidth || 30,
                                            iconHeight: brush.iconHeight || 30
                                        });
                                    } else {
                                        onSelectBrush({ 
                                            ...brush, 
                                            iconUrl: iconSrc,
                                            drawMode: selectedBrush?.id === brush.id ? (selectedBrush.drawMode || 'freehand') : 'freehand',
                                            shapeType: selectedBrush?.id === brush.id ? (selectedBrush.shapeType || 'circle') : 'circle',
                                            lineStyle: selectedBrush?.id === brush.id ? (selectedBrush.lineStyle || 'single') : 'single'
                                        });
                                    }
                                }}
                            >
                                {iconSrc ? (
                                    <img src={iconSrc} alt={brush.name} className="h-full w-full object-contain" />
                                ) : (
                                    <div className="flex h-full w-full items-center justify-center text-xs text-gray-500">N/A</div>
                                )}

                                <span className="pointer-events-none absolute bottom-1 left-1/2 hidden w-[92%] -translate-x-1/2 truncate rounded bg-white/95 px-1.5 py-0.5 text-[10px] text-gray-700 shadow-sm group-hover:block">
                                    {brush.name}
                                </span>
                            </button>
                        );
                    })}
                </div>
                {filteredBrushes.length === 0 && (
                    <div className="mt-8 text-center text-sm text-gray-400">No brushes found</div>
                )}
            </div>

            {/* Premium Brush Options Section */}
            {selectedBrush && (
                <div key={selectedBrush.id} className="border-t border-gray-200 bg-gradient-to-b from-white to-gray-50 p-3.5 space-y-3.5 shadow-inner">
                    {/* Line Configuration Selector */}
                    <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block mb-1.5">Line Configuration</span>
                        <div className="grid grid-cols-3 gap-1 rounded-lg bg-gray-100 p-0.5">
                            {['single', 'double', 'multiple'].map((style) => (
                                <button
                                    key={style}
                                    onClick={() => onSelectBrush({ ...selectedBrush, lineStyle: style })}
                                    className={`rounded-md py-1.5 text-center text-xs font-semibold capitalize transition-all ${
                                        (selectedBrush.lineStyle || 'single') === style
                                            ? 'bg-white text-gray-800 shadow-sm font-bold border border-gray-200/20'
                                            : 'text-gray-500 hover:text-gray-900'
                                    }`}
                                >
                                    {style}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Mode Selector */}
                    <div className="animate-in fade-in slide-in-from-bottom-2 duration-300 delay-100">
                        <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block mb-1.5">Drawing Mode</span>
                        <div className="grid grid-cols-2 gap-1 rounded-lg bg-gray-100 p-0.5">
                            {[
                                { id: 'freehand', label: 'Freehand' },
                                { id: 'shape', label: 'Draw Shape' }
                            ].map((modeOpt) => (
                                <button
                                    key={modeOpt.id}
                                    onClick={() => onSelectBrush({ ...selectedBrush, drawMode: modeOpt.id })}
                                    className={`rounded-md py-1.5 text-center text-xs font-semibold transition-all ${
                                        (selectedBrush.drawMode || 'freehand') === modeOpt.id
                                            ? 'bg-white text-gray-800 shadow-sm font-bold border border-gray-200/20'
                                            : 'text-gray-500 hover:text-gray-900'
                                    }`}
                                >
                                    {modeOpt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Shape Picker (shown only in shape mode) */}
                    {(selectedBrush.drawMode === 'shape') && (
                        <div className="animate-in fade-in slide-in-from-top-1 duration-150">
                            <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block mb-1.5">Shape Outline</span>
                            <div className="grid grid-cols-4 gap-1.5">
                                {[
                                    { id: 'circle', label: 'Circle', svg: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="12" cy="12" r="8" /></svg> },
                                    { id: 'rect', label: 'Rectangle', svg: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><rect x="4" y="4" width="16" height="16" rx="2" /></svg> },
                                    { id: 'line', label: 'Line', svg: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="4" y1="20" x2="20" y2="4" /></svg> },
                                    { id: 'arrow', label: 'Arrow', svg: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="4" y1="20" x2="18" y2="6" /><polyline points="12 6 18 6 18 12" /></svg> }
                                ].map((shapeOpt) => (
                                    <button
                                        key={shapeOpt.id}
                                        title={shapeOpt.label}
                                        onClick={() => onSelectBrush({ ...selectedBrush, shapeType: shapeOpt.id })}
                                        className={`flex flex-col items-center justify-center rounded-xl border py-2 px-1 transition-all duration-150 ${
                                            (selectedBrush.shapeType || 'circle') === shapeOpt.id
                                                ? 'border-emerald-500 bg-emerald-50/60 text-emerald-700 font-bold shadow-sm scale-102'
                                                : 'border-gray-200 bg-white text-gray-400 hover:border-gray-300 hover:text-gray-600'
                                        }`}
                                    >
                                        {shapeOpt.svg}
                                        <span className="text-[10px] mt-1 font-medium">{shapeOpt.label}</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Context Deletion Button */}
                    {selectedBrushNodeId && (
                        <button
                            onClick={() => onDeleteNode(selectedBrushNodeId)}
                            className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 hover:border-rose-300 active:scale-[0.98] transition-all"
                        >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6" />
                            </svg>
                            Delete Selected Stroke
                        </button>
                    )}
                </div>
            )}

            <div className="border-t border-gray-100 bg-white py-2.5 px-3.5 text-xs font-semibold text-gray-700 italic">
                {selectedBrush ? `${selectedBrush.name} active. Click on canvas to start drawing.` : 'Select a brush and click on canvas to start drawing.'}
            </div>


            <style>{`
                .panel-pop-in {
                    animation: panelPopIn 260ms cubic-bezier(0.22, 1, 0.36, 1);
                    transform-origin: left center;
                }

                .panel-section {
                    opacity: 0;
                    transform: translateY(4px);
                    animation: panelSectionIn 220ms ease-out forwards;
                }

                .panel-delay-1 { animation-delay: 70ms; }
                .panel-delay-2 { animation-delay: 110ms; }
                .panel-delay-3 { animation-delay: 150ms; }
                .panel-delay-4 { animation-delay: 190ms; }
                .panel-delay-5 { animation-delay: 220ms; }

                @keyframes panelPopIn {
                    0% {
                        opacity: 0;
                        transform: translateY(-50%) translateX(-10px) scale(0.985);
                    }
                    100% {
                        opacity: 1;
                        transform: translateY(-50%) translateX(0) scale(1);
                    }
                }

                @keyframes panelPopOut {
                    0% {
                        opacity: 1;
                        transform: translateY(-50%) translateX(0) scale(1);
                    }
                    100% {
                        opacity: 0;
                        transform: translateY(-50%) translateX(-12px) scale(0.985);
                    }
                }

                .panel-pop-out {
                    animation: panelPopOut 220ms cubic-bezier(0.4, 0, 1, 1) forwards;
                }

                @keyframes panelSectionIn {
                    0% {
                        opacity: 0;
                        transform: translateY(4px);
                    }
                    100% {
                        opacity: 1;
                        transform: translateY(0);
                    }
                }

                .brush-scrollbar::-webkit-scrollbar {
                    width: 8px;
                    height: 8px;
                }
                .brush-scrollbar::-webkit-scrollbar-track {
                    background: #eceff3;
                    border-radius: 999px;
                }
                .brush-scrollbar::-webkit-scrollbar-thumb {
                    background: #98a2b3;
                    border-radius: 999px;
                }
                .brush-scrollbar::-webkit-scrollbar-thumb:hover {
                    background: #6b7280;
                }
                .brush-scrollbar {
                    scrollbar-width: thin;
                    scrollbar-color: #98a2b3 #eceff3;
                }
                @keyframes optionsSlideUp {
                    from {
                        opacity: 0;
                        transform: translateY(12px);
                    }
                    to {
                        opacity: 1;
                        transform: translateY(0);
                    }
                }
                .options-slide-up {
                    animation: optionsSlideUp 280ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
                }
            `}</style>
        </div>
        </>
    );
};

export default BrushPanel;

