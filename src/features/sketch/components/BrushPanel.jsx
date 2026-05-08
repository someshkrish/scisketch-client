import React, { useMemo, useState } from 'react';
import { Search, X, Star } from 'lucide-react';
import { BiologicalBrushes } from '@/utils/brushUtils';

const svgContext = require.context('./Assets/Assets', true, /\.svg$/);
const allSvgs = {};
svgContext.keys().forEach((key) => {
    allSvgs[key] = svgContext(key);
});

export const BrushPanel = ({ isOpen, isClosing = false, selectedBrush, onSelectBrush, onClose }) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [activeTab, setActiveTab] = useState('All');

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
        <div className={`${isClosing ? 'panel-pop-out pointer-events-none' : 'panel-pop-in'} absolute left-20 top-1/2 z-30 flex h-[500px] w-80 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white/95 shadow-xl backdrop-blur-xl`}>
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
                                onClick={() => onSelectBrush({ ...brush, iconUrl: iconSrc })}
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

            <div className="panel-section panel-delay-5 border-t border-gray-200 bg-white px-3 py-2 text-xs text-gray-600">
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
            `}</style>
        </div>
        </>
    );
};

export default BrushPanel;
