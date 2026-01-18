import { useState, useEffect } from "react";
import KebabMenu from "./KebabMenu";
import TopNav from "./TopBar";
import { HiDatabase } from "react-icons/hi";
import { MdOutlineAutoGraph, MdTableChart, MdContentCopy, MdEdit, MdDelete } from "react-icons/md";
import { BsFileEarmarkBarGraphFill } from "react-icons/bs";
import { FiChevronDown, FiChevronRight, FiChevronsLeft, FiChevronsRight } from "react-icons/fi";

// Colors (Sage Green Theme)
const THEME = {
  panelBg: "bg-[#EFF1E9]",    // Sage Green Panel
  surface: "bg-white",        // White cards
  textMain: "text-[#2D4A3E]", // Lighter Dark Jungle Green
  textMuted: "text-[#2D4A3E]",// Lighter Dark Jungle Green (more visible)
  line: "border-[#D1D5D0]"    // Guide line color
};

const DatasetAndGraphIllustrationPage = () => {
  const [activeItem, setActiveItem] = useState("Column Name 1"); 
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [contextMenu, setContextMenu] = useState({ show: false, x: 0, y: 0, type: null, datasetIndex: null, itemIndex: null });

  // Helper state to delay content rendering slightly for smoother effect
  const [showContent, setShowContent] = useState(true);

  // Sync content visibility with sidebar state with a slight delay
  useEffect(() => {
    if (isSidebarOpen) {
        // Show content immediately when opening
        const timer = setTimeout(() => setShowContent(true), 100);
        return () => clearTimeout(timer);
    } else {
        // Hide content immediately when closing
        setShowContent(false);
    }
  }, [isSidebarOpen]);

  const [datasets, setDatasets] = useState([
    {
      name: "Dataset 1",
      expanded: true, 
      items: [
        {
          name: "Column Name 1",
          expanded: true,
          graphs: [{ name: "Sales Trend" }, { name: "Revenue Dist" }],
          analyses: [{ name: "Regression" }, { name: "Outlier Check" }]
        },
        {
            name: "Column Name 2",
            expanded: false,
            graphs: [{ name: "Graph A" }],
            analyses: [{ name: "Analysis B" }]
          }
      ]
    },
    {
      name: "Dataset 2",
      expanded: false,
      items: [
        {
          name: "User Data",
          expanded: false,
          graphs: [{ name: "Demographics" }],
          analyses: []
        }
      ]
    },
  ]);

  const toggleDataset = (datasetIndex) => {
    // Prevent interaction when sidebar is closed
    if (!isSidebarOpen) return;
    setDatasets(prev => prev.map((dataset, index) =>
      index === datasetIndex ? { ...dataset, expanded: !dataset.expanded } : dataset
    ));
  };

  const toggleColumn = (datasetIndex, itemIndex, itemName) => {
    // Prevent interaction when sidebar is closed
    if (!isSidebarOpen) return;
    setActiveItem(itemName); 
    setDatasets(prev => prev.map((dataset, dIndex) =>
      dIndex === datasetIndex
        ? {
            ...dataset,
            items: dataset.items.map((item, iIndex) =>
              iIndex === itemIndex ? { ...item, expanded: !item.expanded } : item
            )
          }
        : dataset
    ));
  };

  const handleContextMenu = (e, type, datasetIndex, itemIndex = null) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({
      show: true,
      x: e.clientX,
      y: e.clientY,
      type,
      datasetIndex,
      itemIndex
    });
  };

  const closeContextMenu = () => {
    setContextMenu({ show: false, x: 0, y: 0, type: null, datasetIndex: null, itemIndex: null });
  };

  // Close context menu on click outside
  useEffect(() => {
    const handleClick = () => closeContextMenu();
    if (contextMenu.show) {
      document.addEventListener('click', handleClick);
      return () => document.removeEventListener('click', handleClick);
    }
  }, [contextMenu.show]);

  return (
    <div className="relative w-screen h-screen bg-white overflow-hidden font-sans">
      <TopNav />
      
      {/* Sidebar Container */}
      <div 
        className={`
            absolute top-20 left-0 h-[calc(100vh-80px)] 
            ${THEME.panelBg} shadow-lg 
            rounded-tr-[20px] flex flex-col 
            transition-all duration-300 ease-in-out
            overflow-hidden
            ${isSidebarOpen ? 'w-56' : 'w-12'} 
        `}
      >
        
        {/* Header with Toggle Button */}
        <div className={`flex items-center px-4 py-4 min-w-[3rem] transition-all duration-300 ${isSidebarOpen ? 'justify-end' : 'justify-center'}`}>
             <button 
                onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                className="text-gray-400 hover:text-gray-600 focus:outline-none transition-transform duration-300"
             >
                 {isSidebarOpen ? <FiChevronsLeft size={20}/> : <FiChevronsRight size={20}/>}
             </button>
        </div>

        {/* FIX: Removed "!isSidebarOpen && 'hidden'". 
            Added 'opacity' transition and 'whitespace-nowrap'.
            Added 'min-w-[14rem]' to force the inner content to stay wide even when parent shrinks.
        */}
        <div className={`
            flex-1 overflow-y-auto overflow-x-hidden pr-1 
            whitespace-nowrap 
            transition-opacity duration-200 scrollbar-hide
            ${showContent ? 'opacity-100' : 'opacity-0'}
        `} style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
            {/* Inner Wrapper forces width to stay consistent so text doesn't wrap */}
            <div className="flex flex-col gap-1 px-2 min-w-[14rem]">
                
                {datasets.map((dataset, datasetIndex) => (
                <div key={datasetIndex} className="mb-2">
                    
                    {/* Level 1: Dataset Header */}
                    <div
                        className={`group flex justify-between items-center px-2 py-2 rounded-lg cursor-pointer transition-colors ${
                            !dataset.expanded ? 'hover:bg-black/5' : ''
                        }`}
                        onClick={() => toggleDataset(datasetIndex)}
                        onContextMenu={(e) => handleContextMenu(e, 'dataset', datasetIndex)}
                    >
                        <div className="flex items-center gap-2">
                            <HiDatabase size={16} className={THEME.textMuted} />
                            <div className={`font-semibold text-sm ${THEME.textMain}`}>
                                {dataset.name}
                            </div>
                        </div>
                        <div className={`text-xs ${THEME.textMuted}`}>
                            {dataset.expanded ? <FiChevronDown /> : <FiChevronRight />}
                        </div>
                    </div>

                    {/* Level 1 Content (Columns) */}
                    <div
                    className={`relative ml-3 pl-3 border-l ${THEME.line} overflow-hidden transition-all duration-300 ease-in-out ${
                        dataset.expanded ? 'max-h-[2000px] opacity-100 mt-1' : 'max-h-0 opacity-0'
                    }`}
                    >
                        {dataset.items.map((item, itemIndex) => {
                            const isActive = activeItem === item.name;
                            
                            return (
                            <div key={itemIndex} className="mb-2">
                                {/* Level 2: Column Name */}
                                <div
                                    onClick={() => toggleColumn(datasetIndex, itemIndex, item.name)}
                                    onContextMenu={(e) => handleContextMenu(e, 'column', datasetIndex, itemIndex)}
                                    className={`
                                        flex justify-between items-center px-2 py-2.5 rounded-lg cursor-pointer text-sm transition-all
                                        ${isActive 
                                            ? `${THEME.surface} shadow-sm border border-black/5`
                                            : `hover:bg-black/5 text-[#555]`
                                        }
                                    `}
                                >
                                    <div className="flex items-center gap-2">
                                        <MdTableChart size={15} className={isActive ? THEME.textMain : THEME.textMuted} />
                                        <span className={`font-medium text-xs ${isActive ? THEME.textMain : THEME.textMuted}`}>
                                            {item.name}
                                        </span>
                                    </div>
                                    {item.expanded ? <FiChevronDown size={12} color="#999"/> : <FiChevronRight size={12} color="#999"/>}
                                </div>

                                {/* Level 3: Graphs & Analyses */}
                                <div
                                    className={`ml-3 pl-3 mt-1 border-l ${THEME.line} overflow-hidden transition-all duration-300 ${
                                        item.expanded ? 'max-h-[500px] opacity-100' : 'max-h-0 opacity-0'
                                    }`}
                                >
                                    {item.graphs.length > 0 && (
                                        <div className="pt-1 pb-1">
                                            {item.graphs.map((graph, gIndex) => (
                                                <div key={gIndex} className="flex items-center justify-between px-2 py-1.5 rounded hover:bg-black/5 cursor-pointer group">
                                                    <div className="flex items-center gap-2">
                                                        <BsFileEarmarkBarGraphFill size={15} className={THEME.textMuted} />
                                                        <span className={`text-xs ${THEME.textMuted} group-hover:text-black font-medium`}>{graph.name}</span>
                                                    </div>
                                                    <KebabMenu type="graph" color="text-black" />
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {item.analyses.length > 0 && (
                                        <div className="pb-1">
                                            {item.analyses.map((analysis, aIndex) => (
                                                <div key={aIndex} className="flex items-center justify-between px-2 py-1.5 rounded hover:bg-black/5 cursor-pointer group">
                                                    <div className="flex items-center gap-2">
                                                        <MdOutlineAutoGraph size={15} className={THEME.textMuted} />
                                                        <span className={`text-xs ${THEME.textMuted} group-hover:text-black font-medium`}>{analysis.name}</span>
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
                ))}
            </div>
        </div>
      </div>
      
      {/* Context Menu */}
      {contextMenu.show && (
        <div
          className="fixed bg-white rounded-lg shadow-lg z-50 min-w-[140px]"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-2 px-3 py-2 hover:bg-gray-100 cursor-pointer text-sm">
            <MdContentCopy size={14} />
            Duplicate
          </div>
          <div className="flex items-center gap-2 px-3 py-2 hover:bg-gray-100 cursor-pointer text-sm">
            <MdEdit size={14} />
            Rename
          </div>
          <div className="flex items-center gap-2 px-3 py-2 hover:bg-red-100 text-red-600 cursor-pointer text-sm">
            <MdDelete size={14} />
            Delete
          </div>
          
              <hr className="border-gray-200" />
              <div className="px-3 py-2 hover:bg-green-100 text-green-700 cursor-pointer text-sm">
                + Add Graph
              </div>
              <div className="px-3 py-2 hover:bg-green-100 text-green-700 cursor-pointer text-sm">
                + Add Analysis
              </div>
        </div>
      )}
    </div>
  );
};

export default DatasetAndGraphIllustrationPage;