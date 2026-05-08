import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, RefreshCw, Clock, CheckCircle2, XCircle, MoreVertical, Edit, Trash2, AlertTriangle } from 'lucide-react';
import { feedback, pdb as pdbColors } from '@/theme/colors';

const RecentProteinList = ({ onSelect, onHover, onEdit, sourceType }) => {
    const [recents, setRecents] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isFetchingMore, setIsFetchingMore] = useState(false);
    const [page, setPage] = useState(0);
    const [hasMore, setHasMore] = useState(true);
    const [error, setError] = useState(null);
    const [menuOpenId, setMenuOpenId] = useState(null);
    const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [isDeleting, setIsDeleting] = useState(false);
    
    const observerTarget = useRef(null);
    const dropdownRef = useRef(null);

    // ... (fetchRecents logic) ...

    const handleMenuToggle = (e, item) => {
        e.stopPropagation();
        if (menuOpenId === item.id) {
            setMenuOpenId(null);
        } else {
            const rect = e.currentTarget.getBoundingClientRect();
            setMenuPosition({
                top: rect.bottom + window.scrollY + 4,
                left: rect.left + window.scrollX
            });
            setMenuOpenId(item.id);
        }
    };

    const fetchRecents = useCallback(async (pageNum = 0) => {
        try {
            if (pageNum === 0) setIsLoading(true);
            else setIsFetchingMore(true);

            let url = `/api/protein/v1/list?page=${pageNum}&size=10`;
            if (sourceType) url += `&sourceType=${sourceType}`;
            
            const response = await fetch(url);
            if (response.ok) {
                const data = await response.json();
                const newItems = data.content || [];
                
                if (pageNum === 0) {
                    setRecents(newItems);
                } else {
                    setRecents(prev => {
                        const existingIds = new Set(prev.map(i => i.id));
                        const uniqueNewItems = newItems.filter(i => !existingIds.has(i.id));
                        return [...prev, ...uniqueNewItems];
                    });
                }
                
                setHasMore(!data.last);
                setPage(pageNum);
            }
        } catch (err) {
            console.error("Failed to fetch structures:", err);
            setError("Failed to load structures");
        } finally {
            setIsLoading(false);
            setIsFetchingMore(false);
        }
    }, [sourceType]);

    // Handle outside click to close dropdown
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setMenuOpenId(null);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Intersection Observer for Infinite Scroll
    useEffect(() => {
        const observer = new IntersectionObserver(
            entries => {
                if (entries[0].isIntersecting && hasMore && !isFetchingMore && !isLoading) {
                    fetchRecents(page + 1);
                }
            },
            { threshold: 0.1 }
        );

        if (observerTarget.current) {
            observer.observe(observerTarget.current);
        }

        return () => observer.disconnect();
    }, [fetchRecents, hasMore, isFetchingMore, isLoading, page]);

    // Reset and Load first page when filters change
    useEffect(() => {
        fetchRecents(0);
    }, [fetchRecents, sourceType]);

    // Separate Polling Effect for Processing Items
    useEffect(() => {
        const interval = setInterval(() => {
            setRecents(currentRecents => {
                const hasProcessing = currentRecents.some(r => r.status === 'PROCESSING' || r.status === 'PENDING');
                if (hasProcessing) {
                    // Fetch enough items to cover the current visible pages (page + 1 pages of 10 items each)
                    let pollUrl = `/api/protein/v1/list?page=0&size=${10 * (page + 1)}`;
                    if (sourceType) pollUrl += `&sourceType=${sourceType}`;

                    fetch(pollUrl)
                        .then(res => res.ok ? res.json() : null)
                        .then(data => {
                            if (data && data.content) {
                                setRecents(prev => {
                                    const updated = [...prev];
                                    const existingIds = new Set(prev.map(i => i.id));
                                    
                                    data.content.forEach(newItem => {
                                        const idx = updated.findIndex(item => item.id === newItem.id);
                                        if (idx !== -1) {
                                            // Update existing item in place to maintain sorting/position
                                            updated[idx] = newItem;
                                        } else {
                                            // Only add if it's not already there (prevents unshift duplicates)
                                            if (!existingIds.has(newItem.id)) {
                                                updated.unshift(newItem);
                                                existingIds.add(newItem.id);
                                            }
                                        }
                                    });
                                    return updated;
                                });
                            }
                        })
                        .catch(err => console.error("Polling failed:", err));
                }
                return currentRecents;
            });
        }, 3000);

        return () => clearInterval(interval);
    }, [page, sourceType]);

    const handleSelect = (item) => {
        if (item.status === 'COMPLETED') {
            onSelect({
                ...item,
                insertUrl: `/api/s3/download/${item.originalImageKey}`
            });
        }
    };

    const handleDelete = async (id) => {
        setIsDeleting(true);
        try {
            const response = await fetch(`/api/protein/v1/recent/${id}`, {
                method: 'DELETE'
            });
            if (response.ok) {
                setRecents(prev => prev.filter(item => item.id !== id));
                setConfirmDeleteId(null);
            } else {
                alert("Failed to delete structure.");
            }
        } catch (err) {
            console.error("Delete failed:", err);
            alert("An error occurred during deletion.");
        } finally {
            setIsDeleting(false);
        }
    };

    if (isLoading && page === 0) return (
        <div className="flex justify-center items-center p-8">
            <Loader2 className="w-6 h-6 animate-spin" style={{ color: pdbColors.spinnerColor }} />
        </div>
    );

    if (error && recents.length === 0) return (
        <div className="text-red-500 text-sm p-4 text-center">
            {error}
        </div>
    );

    if (!isLoading && recents.length === 0) return (
        <div className="text-slate-400 text-sm p-8 text-center bg-slate-50 rounded-lg border border-dashed border-slate-200">
            No structures found.
        </div>
    );

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 p-1">
                {recents.map((item) => (
                    <div 
                        key={item.id}
                        className="group relative aspect-square rounded-lg transition-all cursor-pointer flex items-center justify-center p-1"
                        style={{
                            background: item.status === 'COMPLETED' ? pdbColors.tileBg : '#FFFFFF',
                            border: `1px solid ${menuOpenId === item.id ? pdbColors.tileHoverBorder : pdbColors.tileBorder}`,
                            boxShadow: menuOpenId === item.id ? `0 4px 14px ${pdbColors.tileHoverShadow}` : 'none',
                        }}
                        onClick={() => handleSelect(item)}
                        onMouseEnter={() => onHover(item)}
                        onMouseLeave={() => onHover(null)}
                    >
                        {item.status === 'PROCESSING' || item.status === 'PENDING' ? (
                            <div className="flex flex-col items-center justify-center gap-2 aspect-square w-full">
                                <Loader2 className="w-5 h-5 animate-spin" style={{ color: pdbColors.spinnerColor }} />
                                <span className="text-[10px] text-slate-400 font-medium">Processing...</span>
                            </div>
                        ) : item.status === 'FAILED' ? (
                            <div className="flex flex-col items-center justify-center gap-2 aspect-square w-full">
                                <XCircle className="w-5 h-5 text-red-400" />
                                <span className="text-[10px] text-red-400 font-medium">Failed</span>
                            </div>
                        ) : (
                            <img 
                                src={`/api/s3/download/${item.iconKey || item.thumbnailKey}`} 
                                alt={item.pdbId}
                                className="w-full h-full object-contain"
                            />
                        )}
                        
                        {item.status === 'COMPLETED' && (
                            <>
                                <div className="absolute top-0.5 right-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <CheckCircle2 className="w-3 h-3 fill-white" style={{ color: pdbColors.badgeText }} />
                                </div>
                                <button
                                    className="absolute top-0.5 left-0.5 w-5 h-5 rounded border shadow-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-10"
                                    style={{
                                        background: 'rgba(255,255,255,0.95)',
                                        borderColor: pdbColors.subtleBorder,
                                    }}
                                    onClick={(e) => handleMenuToggle(e, item)}
                                >
                                    <MoreVertical size={12} style={{ color: pdbColors.tileHint }} />
                                </button>
                            </>
                        )}
                    </div>
                ))}
            </div>

            {menuOpenId && createPortal(
                <div 
                    ref={dropdownRef}
                    className="fixed w-32 rounded-lg z-[150] py-1 animate-in zoom-in-95 duration-100"
                    style={{
                        top: menuPosition.top,
                        left: menuPosition.left,
                        background: pdbColors.detailCardBg,
                        border: `1px solid ${pdbColors.detailCardBorder}`,
                        boxShadow: `0 14px 34px ${pdbColors.detailCardShadow}`,
                    }}
                    onClick={(e) => e.stopPropagation()}
                >
                    <button 
                        className="w-full px-3 py-1.5 text-left text-xs font-medium flex items-center gap-2"
                        style={{ color: pdbColors.detailText }}
                        onClick={() => {
                            const targetItem = recents.find(r => r.id === menuOpenId);
                            setMenuOpenId(null);
                            if (targetItem) onEdit(targetItem);
                        }}
                    >
                        <Edit size={12} style={{ color: pdbColors.menuIcon }} />
                        Edit
                    </button>
                    <div className="h-px mx-1 my-0.5" style={{ background: pdbColors.subtleBorder }} />
                    <button 
                        className="w-full px-3 py-1.5 text-left text-xs font-medium flex items-center gap-2"
                        style={{ color: pdbColors.menuDanger }}
                        onClick={() => {
                            const targetId = menuOpenId;
                            setMenuOpenId(null);
                            setConfirmDeleteId(targetId);
                        }}
                    >
                        <Trash2 size={12} style={{ color: pdbColors.menuDanger }} />
                        Delete
                    </button>
                </div>,
                document.body
            )}

            {/* sentinel for infinite scroll */}
            <div ref={observerTarget} className="h-4 flex justify-center">
                {isFetchingMore && (
                    <Loader2 className="w-4 h-4 animate-spin" style={{ color: pdbColors.spinnerColor }} />
                )}
            </div>

            {/* Delete Confirmation Modal */}
            {confirmDeleteId && createPortal(
                <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[2px] animate-in fade-in duration-200">
                    <div className="rounded-2xl max-w-sm w-full p-6 border animate-in zoom-in-95 duration-200" style={{ background: pdbColors.detailCardBg, borderColor: pdbColors.dangerBorder }}>
                        <div className="w-12 h-12 rounded-full flex items-center justify-center mb-4" style={{ background: pdbColors.menuDangerBg }}>
                            <AlertTriangle size={24} style={{ color: pdbColors.menuDanger }} />
                        </div>
                        <h3 className="text-lg font-bold text-slate-900 mb-2">Delete Structure?</h3>
                        <p className="text-sm text-slate-500 mb-6 leading-relaxed">
                            This action cannot be undone. All saved images for this protein structure will be permanently removed.
                        </p>
                        <div className="flex gap-3">
                            <button 
                                disabled={isDeleting}
                                className="grow px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-bold transition-colors disabled:opacity-50"
                                onClick={() => setConfirmDeleteId(null)}
                            >
                                Cancel
                            </button>
                            <button 
                                disabled={isDeleting}
                                className="grow px-4 py-2 text-white rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                                style={{ background: feedback.danger.bg }}
                                onClick={() => handleDelete(confirmDeleteId)}
                            >
                                {isDeleting ? <Loader2 size={14} className="animate-spin" /> : 'Delete'}
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default RecentProteinList;
