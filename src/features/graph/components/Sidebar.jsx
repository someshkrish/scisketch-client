import React, { useRef, useState } from 'react';
import { HiDatabase } from "react-icons/hi";
import { MdTableChart, MdOutlineAutoGraph } from "react-icons/md";
import { BsFileEarmarkBarGraphFill } from "react-icons/bs";
import { FiChevronDown, FiChevronRight, FiChevronsLeft, FiChevronsRight, FiPlus } from "react-icons/fi";
import { KebabMenu } from "@/components";
import { tw, brand } from '@/theme/colors';
import { useI18n } from '@/features/i18n';

const Sidebar = ({ 
    isSidebarOpen, 
    setIsSidebarOpen, 
    datasets, 
    setDatasets, 
    activeDatasetIndex, 
    selectDataset, 
    activeItem, 
    toggleDatasetExpansion, 
    toggleSubDatasetExpansion, 
    toggleColumn, 
    currentGraph, 
    viewMode, 
    showGraph, 
    handleFileUpload,
    handleCreateEmptySheet,
    handleContextMenu,
    showContent
}) => {
    const { t } = useI18n();
    const fileInputRef = useRef(null);
    const [showAddMenu, setShowAddMenu] = useState(false);
    const addMenuRef = useRef(null);

    return (
        <div 
            className={`
                absolute top-20 left-0 h-[calc(100vh-80px)] 
                bg-white shadow-lg 
                rounded-tr-[20px] flex flex-col 
                transition-all duration-300 ease-in-out
                overflow-hidden
                ${isSidebarOpen ? 'w-[230px]' : 'w-12'} 
            `}
        >
            
            {/* Header with Toggle Button */}
            <div className={`flex items-center px-4 py-4 min-w-[3rem] transition-all duration-300 ${isSidebarOpen ? 'justify-between' : 'justify-center'}`}>

                {isSidebarOpen && (
                    <>
                        <input 
                            type="file" 
                            ref={fileInputRef}
                            onChange={(e) => { handleFileUpload(e); setShowAddMenu(false); }} 
                            accept=".csv, .xlsx, .xls" 
                            className="hidden" 
                        />
                        <div className="relative" ref={addMenuRef}>
                            <button 
                                onClick={() => setShowAddMenu(v => !v)}
                                className={`text-black hover:bg-black/5 p-1.5 rounded-full transition-colors`}
                                title={t('graph.sidebar.addDataset')}
                            >
                                <FiPlus size={20}/>
                            </button>
                            {showAddMenu && (
                                <>
                                    <div className="fixed inset-0 z-40" onClick={() => setShowAddMenu(false)} />
                                    <div className="absolute left-0 top-9 z-50 bg-white border border-gray-200 rounded-lg shadow-lg overflow-hidden" style={{ minWidth: 180 }}>
                                        <button
                                            className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors text-left"
                                            onClick={() => { handleCreateEmptySheet(); setShowAddMenu(false); }}
                                        >
                                            <FiPlus size={14} className="text-gray-500" />
                                            {t('graph.sidebar.newEmptySheet')}
                                        </button>
                                        <div className="border-t border-gray-100" />
                                        <button
                                            className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors text-left"
                                            onClick={() => { fileInputRef.current?.click(); setShowAddMenu(false); }}
                                        >
                                            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className="text-gray-500 flex-shrink-0">
                                                <path d="M2 12L2 13C2 13.5523 2.44772 14 3 14H13C13.5523 14 14 13.5523 14 13V12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                                                <path d="M8 2V10M8 2L5 5M8 2L11 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                            </svg>
                                            {t('graph.sidebar.uploadFile')}
                                        </button>
                                    </div>
                                </>
                            )}
                        </div>
                    </>
                )}

                <button 
                    onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                    className="text-gray-400 hover:text-gray-600 focus:outline-none transition-transform duration-300"
                >
                    {isSidebarOpen ? <FiChevronsLeft size={20}/> : <FiChevronsRight size={20}/>}
                </button>
            </div>

            <div className={`
                flex-1 overflow-y-auto overflow-x-hidden pr-1 
                whitespace-nowrap 
                transition-opacity duration-200 scrollbar-hide
                ${showContent ? 'opacity-100' : 'opacity-0'}
            `} style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
                {/* Inner Wrapper forces width to stay consistent so text doesn't wrap */}
                <div className="flex flex-col gap-1 px-3 min-w-[14rem]">
                    
                    {datasets.map((dataset, datasetIndex) => {
                    const isDatasetActive = activeDatasetIndex === datasetIndex;
                    // If viewing dataset directly (no sub-item) -> White Card. Else (viewing child) -> Breadcrumb
                    const isDatasetView = isDatasetActive && !activeItem; 
                    
                    return (
                    <div key={datasetIndex} className="mb-2 transition-all duration-150 ease-in-out">
                        
                        {/* Level 1: Dataset Header */}
                        <div
                            className={`group flex flex-row flex-nowrap justify-between items-center px-2 py-2 rounded-lg cursor-pointer transition-all duration-150 ease-in-out mb-1 ${
                                isDatasetActive
                                    ? `${tw.bgPrimary} ${tw.textSecondary} scale-[1.02] pl-3` 
                                    : 'hover:bg-black/5 hover:pl-3 bg-transparent' 
                            }`}
                            onContextMenu={(e) => handleContextMenu(e, 'dataset', datasetIndex)}
                        >
                            {/* Dataset Name -> Select Data */}
                            <div 
                                className="flex flex-row items-center gap-2 overflow-hidden flex-1 min-w-0"
                                onClick={() => selectDataset(datasetIndex)}
                                style={{ display: 'flex', flexDirection: 'row', flexWrap: 'nowrap' }}
                            >
                                <HiDatabase size={14} style={{ flexShrink: 0 }} className={`transition-colors duration-150 ${isDatasetActive ? tw.textSecondary : 'text-black'}`} />
                                <span style={{ display: 'inline-block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} className={`font-semibold text-sm transition-all duration-150 ${isDatasetActive ? `${tw.textSecondary} font-bold` : 'text-black'}`} title={dataset.name}>
                                    {dataset.name}
                                </span>
                            </div>

                            {/* Chevron -> Toggle Expansion */}
                            <div 
                                className={`text-xs ${isDatasetActive ? `${tw.textSecondary} hover:bg-white/10` : `text-black hover:bg-black/10`} p-1 rounded-full transition-colors`}
                                onClick={(e) => { e.stopPropagation(); toggleDatasetExpansion(datasetIndex); }}
                            >
                                {dataset.expanded ? <FiChevronDown className={isDatasetActive ? tw.textSecondary : ''} /> : <FiChevronRight className={isDatasetActive ? tw.textSecondary : ''} />}
                            </div>
                        </div>

                        {/* Level 1 Content (Columns) */}
                        <div
                        className={`relative ml-3 pl-3 pr-1 border-l ${tw.borderBorder} overflow-hidden transition-all duration-300 ease-in-out ${
                            dataset.expanded ? 'max-h-[2000px] opacity-100 mt-1' : 'max-h-0 opacity-0' // Added pr-1 to prevent clip
                        }`}
                        >
                            {(dataset.items || []).map((item, itemIndex) => {
                                const itemName = item.name || item.subdatasetname;
                                if (!itemName || itemName.trim() === '') return null;

                                // Fix: Ensure item is only active if parent dataset is also active
                                const isActive = isDatasetActive && activeItem === itemName;
                                const isBreadcrumb = isActive; 
                                
                                return (
                                <div key={itemIndex} className="mb-2 transition-all duration-150">
                                    {/* Level 2: SubDataset Name */}
                                    <div
                                        className={`
                                            flex justify-between items-center px-2 py-2.5 rounded-lg cursor-pointer text-sm transition-all duration-150 ease-in-out
                                            ${isActive 
                                                ? `${tw.bgPrimary} ${tw.textSecondary} scale-[1.02] font-semibold pl-3` // Removed shadow-lg
                                                : `hover:bg-black/5 ${tw.textInactive} hover:pl-3 bg-transparent`
                                            }
                                        `}
                                        onContextMenu={(e) => handleContextMenu(e, 'column', datasetIndex, itemIndex)}
                                    >
                                        {/* Name Click -> Select Data */}
                                        <div 
                                            className="flex flex-row flex-nowrap items-center gap-2 overflow-hidden flex-1 min-w-0"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                toggleColumn(datasetIndex, itemIndex, itemName);
                                            }} 
                                            style={{ display: 'flex', flexDirection: 'row', flexWrap: 'nowrap' }}
                                        >
                                            {item.isReport
                                                ? <MdOutlineAutoGraph size={15} style={{ flexShrink: 0 }} className={`transition-colors duration-150 ${isActive ? tw.textSecondary : 'text-black'}`} />
                                                : <MdTableChart size={15} style={{ flexShrink: 0 }} className={`transition-colors duration-150 ${isActive ? tw.textSecondary : 'text-black'}`} />
                                            }
                                            <span style={{ display: 'inline-block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} className={`font-medium text-xs transition-all duration-150 ${isActive ? tw.textSecondary : 'text-black'}`} title={itemName}>
                                                {itemName}
                                            </span>
                                        </div>

                                        {/* Chevron Click -> Toggle Expansion */}
                                        <div 
                                            className="p-1 hover:bg-white/10 rounded-full transition-colors"
                                            onClick={(e) => { e.stopPropagation(); toggleSubDatasetExpansion(datasetIndex, itemIndex); }}
                                        >
                                            {item.expanded ? <FiChevronDown size={14} className={isActive ? tw.textSecondary : 'text-black'}/> : <FiChevronRight size={14} className={isActive ? tw.textSecondary : 'text-black'}/>}
                                        </div>
                                    </div>

                                    {/* Level 3: Graphs & Analyses */}
                                    <div
                                        className={`ml-3 pl-3 pr-1 mt-1 border-l ${tw.borderBorder} overflow-hidden transition-all duration-300 ${ // Added pr-1
                                            item.expanded ? 'max-h-[500px] opacity-100' : 'max-h-0 opacity-0'
                                        }`}
                                    >
                                        {(item.graphs || []).length > 0 && (
                                            <div className="pt-1 pb-1">
                                                {item.graphs.map((graph, gIndex) => {
                                                    // Fix: Ensure graph is only active if parent dataset is also active
                                                    const isGraphActive = isDatasetActive && currentGraph?.name === graph.name && activeItem === itemName && viewMode === 'graph';
                                                    
                                                    return (
                                                    <div 
                                                        key={gIndex} 
                                                        className={`
                                                            flex flex-row flex-nowrap items-center justify-between px-2 py-1.5 rounded-lg cursor-pointer group transition-all duration-150 ease-in-out mb-0.5
                                                            ${isGraphActive 
                                                                ? `${tw.bgPrimary} ${tw.textSecondary} scale-[1.02] pl-3` // Removed shadow-lg
                                                                : 'hover:bg-black/5 hover:pl-3 bg-transparent'
                                                            }
                                                        `}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            showGraph(graph, itemName, datasetIndex);
                                                        }}
                                                        onContextMenu={(e) => { e.stopPropagation(); handleContextMenu(e, 'graph', datasetIndex, itemIndex, gIndex); }}
                                                    >
                                                        <div className="flex flex-row flex-nowrap items-center gap-2 overflow-hidden flex-1 min-w-0" style={{ display: 'flex', flexDirection: 'row', flexWrap: 'nowrap' }}>
                                                            <BsFileEarmarkBarGraphFill size={15} style={{ flexShrink: 0 }} className={isGraphActive ? tw.textSecondary : 'text-black'} />
                                                            <span style={{ display: 'inline-block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} className={`text-xs transition-all duration-150 ${isGraphActive ? `${tw.textSecondary} font-bold` : `text-black font-medium`} ${isGraphActive ? '' : 'group-hover:text-black'}`}>{graph.name}</span>
                                                        </div>
                                                        <button
                                                            className={`px-1.5 py-0.5 text-base opacity-0 group-hover:opacity-100 transition-opacity rounded ${isGraphActive ? tw.textSecondary : 'text-black'}`}
                                                            onClick={(e) => { e.stopPropagation(); handleContextMenu(e, 'graph', datasetIndex, itemIndex, gIndex); }}
                                                            title={t('graph.sidebar.graphOptions')}
                                                        >&#8942;</button>
                                                    </div>
                                                    );
                                                })}

                                                <div className="h-1 w-full" style={{ backgroundImage: `linear-gradient(to bottom, transparent, ${brand.secondary})` }}></div>
                                            </div>
                                        )}

                                        {item.analyses.length > 0 && (
                                            <div className="pb-1">
                                                {item.analyses.map((analysis, aIndex) => (
                                                    <div key={aIndex} className="flex items-center justify-between px-2 py-1.5 rounded hover:bg-black/5 cursor-pointer group">
                                                        <div className="flex items-center gap-2">
                                                            <MdOutlineAutoGraph size={15} className="text-black" />
                                                            <span className={`text-xs text-black group-hover:text-black font-medium`}>{analysis.name}</span>
                                                        </div>
                                                        <KebabMenu type="analyse" color="text-black" />
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                                );
                            })}
                        </div>
                    </div>
                    ); })}

                    {/* Spacer for last item in sidebar */}
                    <div className="h-4"></div>
                </div>
            </div>
        </div>
    );
};

export default Sidebar;
