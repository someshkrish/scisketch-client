import React, { useState, useEffect, useRef, useCallback } from 'react';
import { MdAdd, MdEdit, MdDelete, MdArrowBack } from 'react-icons/md';
import { brand } from '@/theme/colors';
import GraphCreatorPanel from '@/features/graph/components/GraphCreatorPanel';
import GraphEditPanel from '@/features/graph/components/GraphEditPanel';
import { fetchGraphs } from '@/services';
import { useI18n } from '@/features/i18n';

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
  projectId,
}) => {
  const { t } = useI18n();
  const [panelView, setPanelView] = useState('list'); // 'list', 'create', 'edit'

  const activeDataset = datasets?.[activeDatasetIndex];

  const [sidebarGraphs, setSidebarGraphs] = useState([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [isFetching, setIsFetching] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const isFetchingRef = useRef(false);
  const sentinelRef = useRef(null);

  const fetchSidebarGraphs = useCallback(async (pageToFetch, isReset = false) => {
    if (!activeDataset?.id) {
      setSidebarGraphs([]);
      setTotalCount(0);
      setHasMore(false);
      return;
    }
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    setIsFetching(true);
    try {
      const data = await fetchGraphs({
        projectId: projectId || activeDataset.project_id || activeDataset.projectId || '',
        datasetId: activeDataset.id,
        page: pageToFetch,
        size: 10,
        sortBy: 'createdAt',
        sortDir: 'desc'
      });
      if (isReset) {
        setSidebarGraphs(data.content || []);
      } else {
        setSidebarGraphs(prev => [...prev, ...(data.content || [])]);
      }
      setPage(data.number);
      setHasMore(!data.last);
      setTotalCount(data.totalElements || 0);
    } catch (err) {
      console.error("Failed to fetch sidebar graphs:", err);
    } finally {
      isFetchingRef.current = false;
      setIsFetching(false);
    }
  }, [activeDataset?.id, projectId]);

  useEffect(() => {
    if (panelView !== 'list') return;
    setSidebarGraphs([]);
    setPage(0);
    setHasMore(true);
    isFetchingRef.current = false;
    fetchSidebarGraphs(0, true);
  }, [activeDataset?.id, panelView, fetchSidebarGraphs]);

  useEffect(() => {
    if (panelView !== 'list') return;
    const observer = new IntersectionObserver((entries) => {
      const first = entries[0];
      if (first.isIntersecting) {
        if (hasMore && !isFetchingRef.current) {
          fetchSidebarGraphs(page + 1, false);
        }
      }
    }, { threshold: 0.1 });

    const currentSentinel = sentinelRef.current;
    if (currentSentinel) {
      observer.observe(currentSentinel);
    }
    return () => {
      if (currentSentinel) {
        observer.unobserve(currentSentinel);
      }
    };
  }, [panelView, hasMore, page, fetchSidebarGraphs]);

  const handleDeleteClick = (g) => {
    const parentItemName = g.sub_dataset_name || 'SubData';
    if (onDeleteGraph) {
      onDeleteGraph({ ...g, parentItemName });
    }
    setSidebarGraphs(prev => prev.filter(graph => graph.id !== g.id));
    setTotalCount(prev => Math.max(0, prev - 1));
  };

  const handleEditClick = (g) => {
    const parentItemName = g.sub_dataset_name || 'SubData';
    const graphObj = { ...g, parentItemName };
    setCurrentGraph(graphObj);
    showGraph(graphObj, parentItemName);
    setPanelView('edit');
    setViewMode('graph');
  };

  // When viewMode changes from outside, sync panelView
  React.useEffect(() => {
    if (viewMode === 'graph' && currentGraph) {
      setPanelView('edit');
    } else if (viewMode === 'table') {
      setPanelView('list');
    }
  }, [viewMode, currentGraph]);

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
          <h2 className="text-base font-bold text-gray-800">{t('graph.rightSidebar.createGraphTitle')}</h2>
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
          <h2 className="text-base font-bold text-gray-800 text-truncate">{currentGraph.name || t('graph.rightSidebar.editGraphFallback')}</h2>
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
        <h2 className="text-base font-bold text-gray-800">{t('graph.rightSidebar.graphsCount', { count: totalCount })}</h2>
      </div>

      {/* Graph List */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 relative min-h-0">
        {sidebarGraphs.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center text-gray-400 mt-10 px-4">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="mb-3 opacity-50">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
              <line x1="3" y1="9" x2="21" y2="9"></line>
              <line x1="9" y1="21" x2="9" y2="9"></line>
            </svg>
            <p className="text-sm">{t('graph.rightSidebar.noGraphs')}</p>
          </div>
        ) : (
          <>
            {sidebarGraphs.map((g, idx) => (
              <div key={idx} className="flex flex-col p-3 rounded-xl border border-gray-200 hover:border-gray-300 bg-white shadow-sm transition-all group shrink-0">
                <div className="flex justify-between items-start mb-2">
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-semibold text-gray-800 truncate">{g.name}</span>
                    <span className="text-xs text-gray-500 capitalize">{t('graph.rightSidebar.typeGraph', { type: g.type })}</span>
                  </div>
                  <button 
                    onClick={() => handleDeleteClick(g)}
                    className="text-gray-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity z-10"
                  >
                    <MdDelete size={16} />
                  </button>
                </div>
                <img src={g.image_url || g.imageUrl || g.image} alt={g.name} className="w-full h-24 object-contain bg-gray-50 rounded mb-3 border border-gray-100" />
                <button 
                  onClick={() => handleEditClick(g)}
                  className="w-full flex items-center justify-center gap-1 py-1.5 rounded bg-gray-50 hover:bg-gray-100 text-xs font-semibold text-gray-600 transition-colors border border-gray-200"
                >
                  <MdEdit size={14} /> {t('graph.rightSidebar.editGraph')}
                </button>
              </div>
            ))}
            {/* Sentinel for infinite scroll */}
            {hasMore && (
              <div ref={sentinelRef} className="h-8 flex items-center justify-center text-xs text-gray-400">
                {isFetching ? t('graph.rightSidebar.loadingMore') : ''}
              </div>
            )}
          </>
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
          <MdAdd size={18} /> {t('graph.rightSidebar.createGraph')}
        </button>
      </div>
    </div>
  );
};

export default RightGraphSidebar;
