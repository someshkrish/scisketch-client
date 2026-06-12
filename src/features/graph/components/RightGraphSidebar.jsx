import React, { useState } from 'react';
import { MdAdd, MdEdit, MdDelete, MdArrowBack } from 'react-icons/md';
import { brand } from '@/theme/colors';
import GraphCreatorPanel from '@/features/graph/components/GraphCreatorPanel';
import GraphEditPanel from '@/features/graph/components/GraphEditPanel';

const RightGraphSidebar = ({
  datasets,
  activeDatasetIndex,
  activeItem,
  setActiveItem,
  selectedGraphType,
  setSelectedGraphType,
  graphConfig,
  setGraphConfig,
  handleCreateGraph,
  getColumnsByType,
  setDatasets,
  onFitSaved,
  currentGraph,
  setCurrentGraph,
  viewMode,
  setViewMode,
  showGraph,
  handleRegenerateGraph,
  onDeleteGraph,
  onCreateGraphClick,
}) => {
  const [panelView, setPanelView] = useState('list'); // 'list', 'create', 'edit'

  const activeDataset = datasets?.[activeDatasetIndex];
  
  // Flatten graphs associated with the currently open sheet/subsheet (activeItem)
  const allGraphs = [];
  if (activeDataset && activeDataset.items) {
    activeDataset.items.forEach(item => {
      const isInternal = item.isInternal === true || (item.subdatasetname || item.name || '').toLowerCase().includes('subdata');
      const itemName = item.name || item.subdatasetname;
      
      if (!isInternal) {
        // For standard subsheets, show graphs attached directly to it if active
        if (activeItem !== null && itemName === activeItem) {
          if (item.graphs) {
            item.graphs.forEach(g => {
              allGraphs.push({
                ...g,
                parentItemName: itemName,
              });
            });
          }
        }
      } else {
        // For internal SubData sheets, map them to their parent source sheet
        const sourceSheet = item.sourceSheetName || 'main';
        const isActiveMain = activeItem === null && (sourceSheet === 'main' || sourceSheet === 'main-sheet');
        const isActiveSub = activeItem !== null && sourceSheet === activeItem;

        if (isActiveMain || isActiveSub) {
          if (item.graphs) {
            item.graphs.forEach(g => {
              allGraphs.push({
                ...g,
                parentItemName: itemName, // needs to be the SubData sheet name so delete/selection logic resolves it
              });
            });
          }
        }
      }
    });
  }

  // When viewMode changes from outside, sync panelView
  React.useEffect(() => {
    if (viewMode === 'graph' && currentGraph) {
      setPanelView('edit');
    } else if (viewMode === 'table') {
      setPanelView('list');
    }
  }, [viewMode, currentGraph]);

  const handleEditClick = (graphObj) => {
    setCurrentGraph(graphObj);
    showGraph(graphObj, graphObj.parentItemName);
    setPanelView('edit');
    setViewMode('graph');
  };

  if (panelView === 'create') {
    return (
      <div className="flex flex-col h-full w-[320px] flex-shrink-0 bg-white rounded-2xl border border-gray-100 shadow-[0_4px_20px_rgba(0,0,0,0.04)] overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-100 bg-white shrink-0 z-10">
          <button 
            className="p-1 text-gray-400 hover:text-gray-800 transition-colors rounded hover:bg-gray-100"
            onClick={() => setPanelView('list')}
          >
            <MdArrowBack size={20} />
          </button>
          <h2 className="text-base font-bold text-gray-800">Create Graph</h2>
        </div>
        <div className="flex-1 overflow-hidden relative">
          <GraphCreatorPanel
            selectedGraphType={selectedGraphType}
            setSelectedGraphType={setSelectedGraphType}
            graphConfig={graphConfig}
            setGraphConfig={setGraphConfig}
            handleCreateGraph={async () => {
              await handleCreateGraph();
              setPanelView('list'); // go back to list on success
            }}
            getColumnsByType={getColumnsByType}
            activeDatasetIndex={activeDatasetIndex}
            datasets={datasets}
            setDatasets={setDatasets}
            onFitSaved={onFitSaved}
            activeItem={activeItem}
          />
        </div>
      </div>
    );
  }

  if (panelView === 'edit' && currentGraph) {
    return (
      <div className="flex flex-col h-full w-[320px] flex-shrink-0 bg-white rounded-2xl border border-gray-100 shadow-[0_4px_20px_rgba(0,0,0,0.04)] overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-100 bg-white shrink-0 z-10">
          <button 
            className="p-1 text-gray-400 hover:text-gray-800 transition-colors rounded hover:bg-gray-100"
            onClick={() => {
              setPanelView('list');
              setViewMode('table');
            }}
          >
            <MdArrowBack size={20} />
          </button>
          <h2 className="text-base font-bold text-gray-800 text-truncate">{currentGraph.name || 'Edit Graph'}</h2>
        </div>
        <div className="flex-1 overflow-hidden relative">
          <GraphEditPanel
             currentGraph={currentGraph}
             onRegenerate={handleRegenerateGraph}
             columns={activeDataset?.columns || (activeDataset?.data?.[0] ? Object.keys(activeDataset.data[0]) : [])}
          />
        </div>
      </div>
    );
  }

  // Default List View
  return (
    <div className="flex flex-col h-full w-[320px] flex-shrink-0 bg-white rounded-2xl border border-gray-100 shadow-[0_4px_20px_rgba(0,0,0,0.04)] overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 shrink-0 z-10">
        <h2 className="text-base font-bold text-gray-800">Graphs ({allGraphs.length})</h2>
      </div>

      {/* Graph List */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 relative min-h-0">
        {allGraphs.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center text-gray-400 mt-10 px-4">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="mb-3 opacity-50">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
              <line x1="3" y1="9" x2="21" y2="9"></line>
              <line x1="9" y1="21" x2="9" y2="9"></line>
            </svg>
            <p className="text-sm">No graphs found for this sheet.</p>
          </div>
        ) : (
          allGraphs.map((g, idx) => (
            <div key={idx} className="flex flex-col p-3 rounded-xl border border-gray-200 hover:border-gray-300 bg-white shadow-sm transition-all group shrink-0">
              <div className="flex justify-between items-start mb-2">
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-semibold text-gray-800 truncate">{g.name}</span>
                  <span className="text-xs text-gray-500 capitalize">{g.type} Graph</span>
                </div>
                <button 
                  onClick={() => onDeleteGraph?.(g)}
                  className="text-gray-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity z-10"
                >
                  <MdDelete size={16} />
                </button>
              </div>
              <img src={g.image} alt={g.name} className="w-full h-24 object-contain bg-gray-50 rounded mb-3 border border-gray-100" />
              <button 
                onClick={() => handleEditClick(g)}
                className="w-full flex items-center justify-center gap-1 py-1.5 rounded bg-gray-50 hover:bg-gray-100 text-xs font-semibold text-gray-600 transition-colors border border-gray-200"
              >
                <MdEdit size={14} /> Edit graph
              </button>
            </div>
          ))
        )}
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-gray-100 bg-white shrink-0 z-10">
        <button 
          onClick={onCreateGraphClick}
          className="w-full flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-semibold text-white transition-colors"
          style={{ background: brand.primary }}
          onMouseEnter={(e) => e.currentTarget.style.background = '#1f352c'}
          onMouseLeave={(e) => e.currentTarget.style.background = brand.primary}
        >
          <MdAdd size={18} /> Create graph
        </button>
      </div>
    </div>
  );
};

export default RightGraphSidebar;
