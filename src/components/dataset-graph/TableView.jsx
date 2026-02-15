import React from 'react';
import { MdTableChart } from "react-icons/md";
import { tw } from '../../theme/colors';

const TableView = ({
    datasets,
    activeDatasetIndex,
    tableData,
    tableColumns,
    currentPage,
    setCurrentPage,
    pageInput,
    handlePageInputChange,
    handlePageInputCommit,
    handlePageInputKeyDown,
    rowsPerPage,
    editingCell,
    setEditingCell,
    editValue,
    setEditValue,
    handleSaveCell
}) => {

    if (!datasets[activeDatasetIndex]?.data) {
        return (
            <div className="flex items-center justify-center h-full text-gray-400">
                <div className="text-center p-10">
                    <MdTableChart size={48} className="mx-auto mb-4 opacity-20" />
                    <p>Select a dataset to view data</p>
                </div>
            </div>
        );
    }

    return (
        <div className="bg-white w-full flex flex-col h-full relative">
            {/* Pagination - Top */}
            <div className="p-1.5 border-b border-gray-200 flex justify-between items-center bg-gray-50 rounded-t-lg">
                <button 
                    onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                    disabled={currentPage === 1}
                    className="px-3 py-1 bg-white border border-gray-300 rounded text-sm disabled:opacity-50 hover:bg-gray-100 transition-colors text-gray-700"
                >
                    Previous
                </button>
                <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-600 font-medium">Page</span>
                    <input 
                        type="number" 
                        value={pageInput} 
                        onChange={handlePageInputChange}
                        onBlur={handlePageInputCommit}
                        onKeyDown={handlePageInputKeyDown}
                        className={`w-16 px-2 py-1 text-sm border border-gray-300 rounded text-center focus:outline-none ${tw.focusBorderPrimary}`}
                        min={1}
                        max={Math.ceil(tableData.length / rowsPerPage)}
                    />
                    <span className="text-sm text-gray-600 font-medium">
                        of {Math.ceil(tableData.length / rowsPerPage)}
                    </span>
                </div>
                <button 
                    onClick={() => setCurrentPage(Math.min(Math.ceil(tableData.length / rowsPerPage), currentPage + 1))}
                    disabled={currentPage === Math.ceil(tableData.length / rowsPerPage)}
                    className="px-3 py-1 bg-white border border-gray-300 rounded text-sm disabled:opacity-50 hover:bg-gray-100 transition-colors text-gray-700"
                >
                    Next
                </button>
            </div>

            <div 
                className="overflow-auto flex-1 relative"
                style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
            >
                <style>{`
                    .overflow-auto::-webkit-scrollbar {
                        display: none;
                    }
                `}</style>
                <table className="min-w-full divide-y divide-gray-200 border-separate border-spacing-0">
                    <thead className={`${tw.bgSecondary} sticky top-0 z-10 shadow-sm`}>
                        <tr>
                            {tableColumns.map((header) => (
                                <th key={header} className={`px-3 py-2 text-left text-[10px] font-semibold ${tw.textPrimary} uppercase tracking-wider whitespace-nowrap border-b border-gray-300 border-r last:border-r-0 border-gray-300 ${tw.bgSecondary}`}>
                                    {header}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                        {tableData
                            .slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage)
                            .map((row, i) => {
                                const rowIndex = (currentPage - 1) * rowsPerPage + i;
                                
                                return (
                                    <tr key={i} className="hover:bg-gray-50 transition-colors">
                                        {tableColumns.map((header, j) => {
                                            const isEditing = editingCell?.rowIndex === rowIndex && editingCell?.colKey === header;
                                            const value = row[header];
                                            

                                            return (
                                                <td 
                                                    key={j} 
                                                    className="px-3 py-1.5 whitespace-nowrap text-xs text-gray-600 border-r border-gray-200 last:border-r-0 cursor-text"
                                                    onDoubleClick={() => {
                                                        setEditingCell({ rowIndex, colKey: header });
                                                        setEditValue(value !== null && value !== undefined ? String(value) : '');
                                                    }}
                                                >
                                                    {isEditing ? (
                                                        <input
                                                            type="text"
                                                            value={editValue}
                                                            onChange={(e) => setEditValue(e.target.value)}
                                                            onBlur={() => handleSaveCell(rowIndex, header)}
                                                            onKeyDown={(e) => {
                                                                if (e.key === 'Enter') handleSaveCell(rowIndex, header);
                                                                if (e.key === 'Escape') {
                                                                    setEditingCell(null);
                                                                    setEditValue("");
                                                                }
                                                            }}
                                                            autoFocus
                                                            className="w-full h-full px-1 py-0.5 border-2 border-blue-500 rounded focus:outline-none text-xs"
                                                        />
                                                    ) : (
                                                        value !== null && value !== undefined ? String(value) : ''
                                                    )}
                                                </td>
                                            );
                                        })}
                                    </tr>
                                );
                            })}
                    </tbody>
                </table>
                {/* Spacer to prevent last row from being hidden by blur */}
                <div className="h-8 w-full"></div>
            </div>                  
            
            {/* Bottom Blur Overlay */}
            <div className="absolute bottom-0 left-0 right-0 h-12 bg-gradient-to-t from-white to-transparent pointer-events-none"></div>
        </div>
    );
};

export default TableView;
