import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, Upload, X } from 'lucide-react';
import ProteinViewerModal from './canva/tools/ProteinViewerModal';
import { brand, pdb as pdbColors } from '../theme/colors';

const PdbPanel = ({ isOpen, onClose, onAddShape }) => {
    const [isViewerOpen, setIsViewerOpen] = useState(false);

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
                    style={{
                        borderBottom: `1px solid ${brand.border}`,
                        background: brand.secondary,
                    }}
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
                        style={{
                            background: pdbColors.infoBg,
                            color: pdbColors.infoText,
                        }}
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
                            style={{
                                color: "#6b7280",
                                border: `1px dashed ${brand.border}`,
                            }}
                        >
                            No recent structures viewed.
                        </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-col gap-3">
                        <button
                            onClick={() => setIsViewerOpen(true)}
                            className="w-full py-2.5 px-4 rounded-lg font-medium text-sm transition-colors flex items-center justify-center gap-2"
                            style={{
                                background: pdbColors.btnBg,
                                color: pdbColors.btnText,
                            }}
                            onMouseEnter={e => e.currentTarget.style.background = pdbColors.btnHover}
                            onMouseLeave={e => e.currentTarget.style.background = pdbColors.btnBg}
                        >
                            <Search size={16} />
                            Retrieve from PDB
                        </button>
                        <button
                            onClick={() => alert("Custom upload is a premium feature / coming soon.")}
                            className="w-full py-2.5 px-4 bg-white rounded-lg font-medium text-sm transition-colors flex items-center justify-center gap-2"
                            style={{
                                border: `1px solid ${brand.border}`,
                                color: brand.primary,
                            }}
                        >
                            <Upload size={16} />
                            Upload custom PDB file
                        </button>
                    </div>
                </div>
            </div>

            {/* Render modal via Portal to escape sidebar stacking context */}
            {createPortal(
                <ProteinViewerModal
                    isOpen={isViewerOpen}
                    onClose={() => setIsViewerOpen(false)}
                    onInsert={(imageObj) => {
                        onAddShape(imageObj);
                        setIsViewerOpen(false);
                        onClose();
                    }}
                />,
                document.body
            )}
        </>
    );
};

export default PdbPanel;
