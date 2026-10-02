import React, { useState, useRef, lazy } from 'react';
import { createPortal } from 'react-dom';
import { Search, Upload, X, ArrowRight, FlaskConical, Clock, Loader2 } from 'lucide-react';
import RecentProteinList from './RecentProteinList';
import MountOnFirstOpen from '@/utils/MountOnFirstOpen';

// Mol* is several MB -- fetch it only when the 3D viewer is first opened.
const ProteinViewerModal = lazy(() => import('./ProteinViewerModal'));
import { brand, pdb as pdbColors } from '@/theme/colors';

// ── Themed mini-modal: Enter PDB ID ──────────────────────────────────────────

const PdbIdPrompt = ({ onConfirm, onCancel }) => {
    const [value, setValue] = useState('');
    const inputRef = useRef(null);

    const handleSubmit = (e) => {
        e.preventDefault();
        const trimmed = value.trim().toUpperCase();
        if (trimmed) onConfirm(trimmed);
    };

    return (
        <div
            className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/40 backdrop-blur-sm"
            onClick={(e) => e.target === e.currentTarget && onCancel()}
        >
            <div
                className="bg-white rounded-2xl shadow-2xl w-[340px] overflow-hidden"
                style={{ border: `1px solid ${brand.border}` }}
            >
                {/* Header */}
                <div
                    className="px-5 py-4 flex items-center justify-between"
                    style={{ borderBottom: `1px solid ${pdbColors.panelHeaderBorder}`, background: pdbColors.panelHeaderBg }}
                >
                    <div className="flex items-center gap-2.5">
                        <div
                            className="w-7 h-7 rounded-lg flex items-center justify-center"
                            style={{ background: pdbColors.btnBg }}
                        >
                            <FlaskConical size={14} color="#fff" />
                        </div>
                        <span className="text-sm font-semibold" style={{ color: brand.primary }}>
                            Retrieve from PDB
                        </span>
                    </div>
                    <button
                        onClick={onCancel}
                        className="p-1 rounded-md transition-colors hover:bg-gray-100"
                        style={{ color: brand.primary }}
                    >
                        <X size={14} />
                    </button>
                </div>

                {/* Body */}
                <div className="px-5 py-5">
                    <p className="text-xs text-gray-500 mb-4 leading-relaxed">
                        Enter a 4-character RCSB PDB ID to load the protein structure in the 3D viewer.
                    </p>

                    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
                        <div className="relative">
                            <Search
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                                size={15}
                            />
                            <input
                                ref={inputRef}
                                autoFocus
                                type="text"
                                value={value}
                                onChange={(e) => setValue(e.target.value.toUpperCase())}
                                placeholder="e.g. 1CRN, 4HHB, 2OBJ"
                                maxLength={6}
                                className="w-full pl-9 pr-4 py-2.5 rounded-lg text-sm font-medium border focus:outline-none uppercase tracking-wider transition-shadow"
                                style={{
                                    borderColor: brand.border,
                                    color: brand.primary,
                                    letterSpacing: value ? '0.15em' : undefined,
                                }}
                                onFocus={(e) => (e.target.style.boxShadow = `0 0 0 3px ${pdbColors.focusRing}40`)}
                                onBlur={(e) => (e.target.style.boxShadow = 'none')}
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={!value.trim()}
                            className="w-full py-2.5 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                            style={{
                                background: pdbColors.btnBg,
                                color: pdbColors.btnText,
                            }}
                            onMouseEnter={(e) => { if (value.trim()) e.currentTarget.style.background = pdbColors.btnHover; }}
                            onMouseLeave={(e) => (e.currentTarget.style.background = pdbColors.btnBg)}
                        >
                            Open in Builder
                            <ArrowRight size={15} />
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
};

// ── Main Panel ────────────────────────────────────────────────────────────────

const PdbPanel = ({ isOpen, onClose, onAddShape }) => {
    const [isViewerOpen, setIsViewerOpen]   = useState(false);
    const [isPdbPromptOpen, setIsPdbPromptOpen] = useState(false);
    const [initialPdbId, setInitialPdbId]   = useState('');
    const [initialFile, setInitialFile]     = useState(null);
    const [editTarget, setEditTarget]       = useState(null);
    const [hoveredItem, setHoveredItem]     = useState(null);
    const [filter, setFilter]               = useState(null); // null (All), PDB_SEARCH, FILE_UPLOAD
    const fileInputRef                      = useRef(null);

    const openViewerWithId = (id) => {
        setInitialFile(null);
        setEditTarget(null);
        setInitialPdbId(id);
        setIsPdbPromptOpen(false);
        setIsViewerOpen(true);
    };

    const handleFileChange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setInitialPdbId('');
        setEditTarget(null);
        setInitialFile(file);
        setIsViewerOpen(true);
        e.target.value = '';
    };

    const handleEdit = (item) => {
        setHoveredItem(null); // UX Fix: Clear hover card
        setInitialFile(null);
        setInitialPdbId(item.pdbId);
        setEditTarget(item);
        setIsViewerOpen(true);
    };

    const handleViewerClose = () => {
        setIsViewerOpen(false);
        setInitialPdbId('');
        setInitialFile(null);
        setEditTarget(null);
    };

    if (!isOpen) return null;

    return (
        <>
            <div className="fixed left-20 top-1/2 -translate-y-1/2 z-40 group/panel">
                {/* Main Modal Wrapper - overflow: hidden moved to inner content to allow detail panel to stick out */}
                <div
                    className="w-[340px] h-[600px] rounded-xl flex flex-col relative"
                    style={{
                        background: pdbColors.panelBg,
                        border: `1px solid ${pdbColors.panelBorder}`,
                        boxShadow: `0 8px 30px ${pdbColors.panelShadow}`,
                    }}
                >
                    {/* Inner content with clipping for corners */}
                    <div className="flex flex-col h-full overflow-hidden rounded-xl">
                        {/* Header */}
                        <div
                            className="p-4 flex justify-between items-center"
                            style={{ borderBottom: `1px solid ${pdbColors.panelHeaderBorder}`, background: pdbColors.panelHeaderBg }}
                        >
                            <h3 className="font-semibold" style={{ color: brand.primary }}>
                                Import from PDB
                            </h3>
                            <button
                                onClick={onClose}
                                className="p-1 rounded-md transition-colors"
                                style={{ color: brand.primary }}
                            >
                                <X size={16} />
                            </button>
                        </div>

                        {/* Content */}
                        <div className="p-4 flex-1 overflow-y-auto flex flex-col gap-4 min-h-0">
                            {/* Structures List */}
                            <div className="flex-1 overflow-y-auto min-h-0">
                                <div className="flex items-center justify-between mb-3 sticky top-0 bg-white pb-1 z-10">
                                    <h4 className="text-sm font-medium flex items-center gap-2" style={{ color: brand.primary }}>
                                        Structures
                                    </h4>
                                    
                                    <div className="flex items-center gap-1">
                                        <div className="flex rounded-md p-0.5" style={{ background: pdbColors.filterBg }}>
                                            <button 
                                                onClick={() => setFilter(null)}
                                                className="px-2 py-1 text-[10px] font-bold rounded transition-all"
                                                style={!filter ? {
                                                    background: pdbColors.filterActiveBg,
                                                    color: pdbColors.filterActiveText,
                                                    boxShadow: `inset 0 0 0 1px ${pdbColors.filterActiveBorder}`,
                                                } : {
                                                    color: pdbColors.filterText,
                                                }}
                                            >
                                                All
                                            </button>
                                            <button 
                                                onClick={() => setFilter('PDB_SEARCH')}
                                                className="px-2 py-1 text-[10px] font-bold rounded transition-all"
                                                style={filter === 'PDB_SEARCH' ? {
                                                    background: pdbColors.filterActiveBg,
                                                    color: pdbColors.filterActiveText,
                                                    boxShadow: `inset 0 0 0 1px ${pdbColors.filterActiveBorder}`,
                                                } : {
                                                    color: pdbColors.filterText,
                                                }}
                                            >
                                                Search
                                            </button>
                                            <button 
                                                onClick={() => setFilter('FILE_UPLOAD')}
                                                className="px-2 py-1 text-[10px] font-bold rounded transition-all"
                                                style={filter === 'FILE_UPLOAD' ? {
                                                    background: pdbColors.filterActiveBg,
                                                    color: pdbColors.filterActiveText,
                                                    boxShadow: `inset 0 0 0 1px ${pdbColors.filterActiveBorder}`,
                                                } : {
                                                    color: pdbColors.filterText,
                                                }}
                                            >
                                                Uploads
                                            </button>
                                        </div>
                                    </div>
                                </div>
                                <RecentProteinList 
                                    sourceType={filter}
                                    onHover={setHoveredItem}
                                    onEdit={handleEdit}
                                    onSelect={(item) => {
                                        setHoveredItem(null); // UX Fix: Clear hover card
                                        // Add to canvas
                                        const handleSelect = (item) => {
                                            if (item.status !== 'COMPLETED') return;
                                            
                                            const imageUrl = `/api/s3/download/${item.originalImageKey}`;
                                            const img = new Image();
                                            img.onload = () => {
                                                const MAX_SIZE = 512;
                                                let width = img.width;
                                                let height = img.height;

                                                if (width > MAX_SIZE || height > MAX_SIZE) {
                                                    const ratio = width / height;
                                                    if (width > height) {
                                                        width = MAX_SIZE;
                                                        height = MAX_SIZE / ratio;
                                                    } else {
                                                        height = MAX_SIZE;
                                                        width = MAX_SIZE * ratio;
                                                    }
                                                }

                                                onAddShape({
                                                    id: `protein-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                                                    type: "image",
                                                    url: imageUrl,
                                                    x: 100 + Math.random() * 50,
                                                    y: 100 + Math.random() * 50,
                                                    width: width,
                                                    height: height,
                                                    rotation: 0,
                                                    isPdb: true,
                                                    pdbId: item.pdbId.toUpperCase(),
                                                });
                                                onClose();
                                            };
                                            img.src = imageUrl;
                                        };
                                        handleSelect(item);
                                    }} 
                                />
                            </div>

                            {/* Action Buttons */}
                            <div className="flex flex-row gap-2">
                                <button
                                    onClick={() => setIsPdbPromptOpen(true)}
                                    className="flex-1 py-2.5 px-2 bg-slate-800 rounded-lg font-medium text-[11px] transition-colors flex items-center justify-center gap-1.5"
                                    style={{ background: pdbColors.btnBg, color: pdbColors.btnText }}
                                    onMouseEnter={(e) => (e.currentTarget.style.background = pdbColors.btnHover)}
                                    onMouseLeave={(e) => (e.currentTarget.style.background = pdbColors.btnBg)}
                                >
                                    <Search size={14} />
                                    Retrieve PDB
                                </button>

                                <input
                                    type="file"
                                    accept=".pdb,.ent,.cif,.bcif"
                                    ref={fileInputRef}
                                    onChange={handleFileChange}
                                    className="hidden"
                                />
                                <button
                                    onClick={() => fileInputRef.current?.click()}
                                    className="flex-1 py-2.5 px-2 bg-white rounded-lg font-medium text-[11px] transition-colors flex items-center justify-center gap-1.5 border border-slate-200"
                                    style={{ color: brand.primary }}
                                    onMouseEnter={(e) => (e.currentTarget.style.background = brand.secondary)}
                                    onMouseLeave={(e) => (e.currentTarget.style.background = '#fff')}
                                >
                                    <Upload size={14} />
                                    Upload File
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Hover Detail Panel - Rendered sibling to the main modal to escape overflow-hidden */}
                    {hoveredItem && (
                        <div
                            className="absolute left-[calc(100%+12px)] top-0 w-64 rounded-xl p-4 z-[100] pointer-events-none animate-in fade-in slide-in-from-left-2 duration-200"
                            style={{
                                background: pdbColors.detailCardBg,
                                border: `1px solid ${pdbColors.detailCardBorder}`,
                                boxShadow: `0 8px 30px ${pdbColors.detailCardShadow}`,
                            }}
                        >
                            <div className="flex flex-col gap-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-sm font-black uppercase tracking-tighter mr-2" style={{ color: pdbColors.detailTitle }}>
                                        {hoveredItem.pdbId}
                                    </span>
                                    <div
                                        className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap"
                                        style={{ background: pdbColors.badgeBg, color: pdbColors.badgeText }}
                                    >
                                        <Clock className="w-3 h-3" style={{ color: pdbColors.badgeIcon }} />
                                        {new Date(hoveredItem.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                                    </div>
                                </div>
                                
                                {hoveredItem.title && (
                                    <h5 className="text-[11px] font-bold leading-tight line-clamp-2" style={{ color: pdbColors.detailText }} title={hoveredItem.title}>
                                        {hoveredItem.title.toUpperCase() === hoveredItem.title 
                                            ? hoveredItem.title.charAt(0) + hoveredItem.title.slice(1).toLowerCase() 
                                            : hoveredItem.title}
                                    </h5>
                                )}

                                <div
                                    className="aspect-square w-full rounded-lg overflow-hidden flex items-center justify-center"
                                    style={{ background: pdbColors.subtleBg, border: `1px solid ${pdbColors.subtleBorder}` }}
                                >
                                    {hoveredItem.status === 'COMPLETED' ? (
                                        <div className="w-full h-full relative">
                                            <img 
                                                src={`/api/s3/download/${hoveredItem.thumbnailKey}`} 
                                                alt={hoveredItem.pdbId}
                                                className="w-full h-full object-contain p-2 transition-opacity duration-300"
                                                onLoad={(e) => e.currentTarget.style.opacity = '1'}
                                                style={{ opacity: 0 }}
                                            />
                                            {/* Minimal placeholder while image loads */}
                                            <div className="absolute inset-0 flex items-center justify-center -z-10">
                                                <Loader2 className="w-5 h-5 animate-spin opacity-20" style={{ color: pdbColors.spinnerColor }} />
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="flex flex-col items-center justify-center gap-2 w-full h-full">
                                            <Loader2 className="w-6 h-6 animate-spin" style={{ color: pdbColors.spinnerColor }} />
                                            <span className="text-[10px] font-medium" style={{ color: pdbColors.tileMuted }}>Generating preview...</span>
                                        </div>
                                    )}
                                </div>

                                
                                <div className="pt-2 mt-1" style={{ borderTop: `1px solid ${pdbColors.subtleBorder}` }}>
                                    <span className="text-[9px] flex items-center gap-1.5 uppercase font-black tracking-tight" style={{ color: pdbColors.detailMeta }}>
                                        <ArrowRight className="w-2.5 h-2.5" style={{ color: pdbColors.detailHint }} />
                                        Click to insert into canvas
                                    </span>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* PDB ID prompt mini-modal */}
            {isPdbPromptOpen && createPortal(
                <PdbIdPrompt
                    onConfirm={openViewerWithId}
                    onCancel={() => setIsPdbPromptOpen(false)}
                />,
                document.body
            )}

            {/* Full 3D viewer */}
            {createPortal(
                <MountOnFirstOpen isOpen={isViewerOpen}>
                <ProteinViewerModal
                    isOpen={isViewerOpen}
                    onClose={handleViewerClose}
                    initialPdbId={initialPdbId}
                    initialFile={initialFile}
                    editTarget={editTarget}
                    onInsert={(imageObj) => {
                        onAddShape(imageObj);
                        handleViewerClose();
                        onClose();
                    }}
                />
                </MountOnFirstOpen>,
                document.body
            )}
        </>
    );
};

export default PdbPanel;
