import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Search, Upload, X, ArrowRight, FlaskConical } from 'lucide-react';
import ProteinViewerModal from './canva/tools/ProteinViewerModal';
import { brand, pdb as pdbColors } from '../theme/colors';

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
                    style={{ borderBottom: `1px solid ${brand.border}`, background: brand.secondary }}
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
    const fileInputRef                      = useRef(null);

    const openViewerWithId = (id) => {
        setInitialFile(null);
        setInitialPdbId(id);
        setIsPdbPromptOpen(false);
        setIsViewerOpen(true);
    };

    const handleFileChange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setInitialPdbId('');
        setInitialFile(file);
        setIsViewerOpen(true);
        e.target.value = '';
    };

    const handleViewerClose = () => {
        setIsViewerOpen(false);
        setInitialPdbId('');
        setInitialFile(null);
    };

    if (!isOpen) return null;

    return (
        <>
            <div
                className="absolute left-16 top-0 w-72 h-[450px] bg-white rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.12)] flex flex-col overflow-hidden z-40 transition-all duration-300"
                style={{ border: `1px solid ${brand.border}` }}
            >
                {/* Header */}
                <div
                    className="p-4 flex justify-between items-center"
                    style={{ borderBottom: `1px solid ${brand.border}`, background: brand.secondary }}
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
                <div className="p-4 flex-1 overflow-y-auto flex flex-col gap-4">
                    {/* Info Card */}
                    <div
                        className="text-xs p-3 rounded-lg text-center font-medium"
                        style={{ background: pdbColors.infoBg, color: pdbColors.infoText }}
                    >
                        Create custom protein icons with our PDB builder!
                    </div>

                    {/* Recent List */}
                    <div className="flex-1">
                        <h4 className="text-sm font-medium mb-2" style={{ color: brand.primary }}>
                            Recent Structures
                        </h4>
                        <div
                            className="text-xs italic p-4 text-center rounded-lg"
                            style={{ color: '#6b7280', border: `1px dashed ${brand.border}` }}
                        >
                            No recent structures viewed.
                        </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-col gap-3">
                        <button
                            onClick={() => setIsPdbPromptOpen(true)}
                            className="w-full py-2.5 px-4 rounded-lg font-medium text-sm transition-colors flex items-center justify-center gap-2"
                            style={{ background: pdbColors.btnBg, color: pdbColors.btnText }}
                            onMouseEnter={(e) => (e.currentTarget.style.background = pdbColors.btnHover)}
                            onMouseLeave={(e) => (e.currentTarget.style.background = pdbColors.btnBg)}
                        >
                            <Search size={16} />
                            Retrieve from PDB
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
                            className="w-full py-2.5 px-4 bg-white rounded-lg font-medium text-sm transition-colors flex items-center justify-center gap-2"
                            style={{ border: `1px solid ${brand.border}`, color: brand.primary }}
                            onMouseEnter={(e) => (e.currentTarget.style.background = brand.secondary)}
                            onMouseLeave={(e) => (e.currentTarget.style.background = '#fff')}
                        >
                            <Upload size={16} />
                            Upload custom PDB file
                        </button>
                    </div>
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
                <ProteinViewerModal
                    isOpen={isViewerOpen}
                    onClose={handleViewerClose}
                    initialPdbId={initialPdbId}
                    initialFile={initialFile}
                    onInsert={(imageObj) => {
                        onAddShape(imageObj);
                        handleViewerClose();
                        onClose();
                    }}
                />,
                document.body
            )}
        </>
    );
};

export default PdbPanel;
