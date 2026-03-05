import React, { useRef } from 'react';
import { HiDatabase } from "react-icons/hi";
import { MdTableChart, MdOutlineAutoGraph } from "react-icons/md";
import { BsFileEarmarkBarGraphFill } from "react-icons/bs";
import { FiChevronDown, FiChevronRight, FiChevronsLeft, FiChevronsRight, FiPlus } from "react-icons/fi";
import { KebabMenu } from "@/components";
import { tw, brand } from '@/theme/colors';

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
    handleContextMenu,
    showContent
}) => {
    const fileInputRef = useRef(null);

    return (
        <div 
            className={`
                absolute top-20 left-0 h-[calc(100vh-80px)] 
                ${tw.bgSecondary} shadow-lg 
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
                            onChange={handleFileUpload} 
                            accept=".csv, .xlsx, .xls" 
                            className="hidden" 
                        />
                        <button 
                            onClick={() => fileInputRef.current?.click()}
                            className={`${tw.textPrimary} hover:bg-black/5 p-1.5 rounded-full transition-colors`}
                            title="Add Another Dataset"
                        >
                            <FiPlus size={20}/>
                        </button>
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
                            className={`group flex justify-between items-center px-2 py-2 rounded-lg cursor-pointer transition-all duration-150 ease-in-out mb-1 ${
                                isDatasetActive
                                    ? `${tw.bgPrimary} ${tw.textSecondary} scale-[1.02] pl-3` 
                                    : 'hover:bg-black/5 hover:pl-3 bg-transparent' 
                            }`}
                            onContextMenu={(e) => handleContextMenu(e, 'dataset', datasetIndex)}
                        >
                            {/* Dataset Name -> Select Data */}
                            <div 
                                className="flex items-center gap-2 overflow-hidden flex-1"
                                onClick={() => selectDataset(datasetIndex)}
                            >
                                <HiDatabase size={16} className={`flex-shrink-0 transition-colors duration-150 ${isDatasetActive ? tw.textSecondary : tw.textPrimary}`} />
                                <div className={`font-semibold text-sm truncate transition-all duration-150 ${isDatasetActive ? `${tw.textSecondary} font-bold` : tw.textPrimary}`} title={dataset.name}>
                                    {dataset.name}
                                </div>
                            </div>

                            {/* Chevron -> Toggle Expansion */}
                            <div 
                                className={`text-xs ${isDatasetActive ? `${tw.textSecondary} hover:bg-white/10` : `${tw.textPrimary} hover:bg-black/10`} p-1 rounded-full transition-colors`}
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
                            {dataset.items.map((item, itemIndex) => {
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
                                            className="flex items-center gap-2 overflow-hidden flex-1"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                toggleColumn(datasetIndex, itemIndex, itemName);
                                            }} 
                                        >
                                            <MdTableChart size={15} className={`flex-shrink-0 transition-colors duration-150 ${isActive ? tw.textSecondary : tw.textPrimary}`} />
                                            <span className={`font-medium text-xs truncate transition-all duration-150 ${isActive ? tw.textSecondary : tw.textPrimary}`} title={itemName}>
                                                {itemName}
                                            </span>
                                        </div>

                                        {/* Chevron Click -> Toggle Expansion */}
                                        <div 
                                            className="p-1 hover:bg-white/10 rounded-full transition-colors"
                                            onClick={(e) => { e.stopPropagation(); toggleSubDatasetExpansion(datasetIndex, itemIndex); }}
                                        >
                                            {item.expanded ? <FiChevronDown size={14} className={isActive ? tw.textSecondary : tw.textPrimary}/> : <FiChevronRight size={14} className={isActive ? tw.textSecondary : tw.textPrimary}/>}
                                        </div>
                                    </div>

                                    {/* Level 3: Graphs & Analyses */}
                                    <div
                                        className={`ml-3 pl-3 pr-1 mt-1 border-l ${tw.borderBorder} overflow-hidden transition-all duration-300 ${ // Added pr-1
                                            item.expanded ? 'max-h-[500px] opacity-100' : 'max-h-0 opacity-0'
                                        }`}
                                    >
                                        {item.graphs.length > 0 && (
                                            <div className="pt-1 pb-1">
                                                {item.graphs.map((graph, gIndex) => {
                                                    // Fix: Ensure graph is only active if parent dataset is also active
                                                    const isGraphActive = isDatasetActive && currentGraph?.name === graph.name && activeItem === itemName && viewMode === 'graph';
                                                    
                                                    return (
                                                    <div 
                                                        key={gIndex} 
                                                        className={`
                                                            flex items-center justify-between px-2 py-1.5 rounded-lg cursor-pointer group transition-all duration-150 ease-in-out mb-0.5
                                                            ${isGraphActive 
                                                                ? `${tw.bgPrimary} ${tw.textSecondary} scale-[1.02] pl-3` // Removed shadow-lg
                                                                : 'hover:bg-black/5 hover:pl-3 bg-transparent'
                                                            }
                                                        `}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            showGraph(graph, itemName, datasetIndex);
                                                        }}
                                                    >
                                                        <div className="flex items-center gap-2">
                                                            <BsFileEarmarkBarGraphFill size={15} className={isGraphActive ? tw.textSecondary : tw.textPrimary} />
                                                            <span className={`text-xs ${isGraphActive ? `${tw.textSecondary} font-bold` : `${tw.textPrimary} font-medium`} ${isGraphActive ? '' : 'group-hover:text-black'}`}>{graph.name}</span>
                                                        </div>
                                                        <KebabMenu type="graph" color={isGraphActive ? tw.textSecondary : "text-black"} />
                                                    </div>
                                                    );
                                                })}

                                                <div className={`h-1 w-full bg-gradient-to-b from-transparent to-[${brand.secondary}]`}></div>
                                            </div>
                                        )}

                                        {item.analyses.length > 0 && (
                                            <div className="pb-1">
                                                {item.analyses.map((analysis, aIndex) => (
                                                    <div key={aIndex} className="flex items-center justify-between px-2 py-1.5 rounded hover:bg-black/5 cursor-pointer group">
                                                        <div className="flex items-center gap-2">
                                                            <MdOutlineAutoGraph size={15} className={tw.textPrimary} />
                                                            <span className={`text-xs ${tw.textPrimary} group-hover:text-black font-medium`}>{analysis.name}</span>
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
