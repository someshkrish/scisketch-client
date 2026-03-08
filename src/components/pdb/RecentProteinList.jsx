import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, RefreshCw, Clock, CheckCircle2, XCircle, MoreVertical, Edit, Trash2, AlertTriangle } from 'lucide-react';

const RecentProteinList = ({ onSelect, onHover, onEdit, sourceType }) => {
    const [recents, setRecents] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isFetchingMore, setIsFetchingMore] = useState(false);
    const [page, setPage] = useState(0);
    const [hasMore, setHasMore] = useState(true);
    const [error, setError] = useState(null);
    const [menuOpenId, setMenuOpenId] = useState(null);
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [isDeleting, setIsDeleting] = useState(false);
    
    const observerTarget = useRef(null);
    const dropdownRef = useRef(null);

    const fetchRecents = async (pageNum = 0) => {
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
    };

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
    }, [hasMore, isFetchingMore, isLoading, page]);

    useEffect(() => {
        fetchRecents(0);
        
        const interval = setInterval(() => {
            setRecents(currentRecents => {
                const hasProcessing = currentRecents.some(r => r.status === 'PROCESSING' || r.status === 'PENDING');
                if (hasProcessing) {
                    let url = '/api/protein/v1/list?page=0&size=10';
                    if (sourceType) url += `&sourceType=${sourceType}`;

                    fetch(url)
                        .then(res => res.ok ? res.json() : null)
                        .then(data => {
                            if (data && data.content) {
                                setRecents(prev => {
                                    const updated = [...prev];
                                    data.content.forEach(newItem => {
                                        const idx = updated.findIndex(item => item.id === newItem.id);
                                        if (idx !== -1) updated[idx] = newItem;
                                        else if (page === 0) updated.unshift(newItem); // Handle new items if on first page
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
    }, [sourceType]);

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
            <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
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
                        className={`group relative aspect-square bg-white rounded-lg border transition-all cursor-pointer flex items-center justify-center p-1 ${
                            menuOpenId === item.id ? 'border-blue-400 shadow-sm' : 'border-slate-200 hover:border-blue-400 hover:shadow-sm'
                        }`}
                        onClick={() => handleSelect(item)}
                        onMouseEnter={() => onHover(item)}
                        onMouseLeave={() => onHover(null)}
                    >
                        {item.status === 'PROCESSING' ? (
                            <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                        ) : item.status === 'FAILED' ? (
                            <XCircle className="w-4 h-4 text-red-400" />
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
                                    <CheckCircle2 className="w-3 h-3 text-green-500 fill-white" />
                                </div>
                                <button
                                    className="absolute top-0.5 left-0.5 w-5 h-5 bg-white/90 rounded border border-slate-100 shadow-sm flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-white transition-opacity z-10"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setMenuOpenId(menuOpenId === item.id ? null : item.id);
                                    }}
                                >
                                    <MoreVertical size={12} className="text-slate-500" />
                                </button>
                            </>
                        )}

                        {/* Dropdown Menu */}
                        {menuOpenId === item.id && (
                            <div 
                                ref={dropdownRef}
                                className="absolute top-6 left-0.5 w-32 bg-white rounded-lg shadow-xl border border-slate-100 z-[100] py-1 animate-in zoom-in-95 duration-100"
                                onClick={(e) => e.stopPropagation()}
                            >
                                <button 
                                    className="w-full px-3 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                                    onClick={() => {
                                        setMenuOpenId(null);
                                        onEdit(item);
                                    }}
                                >
                                    <Edit size={12} className="text-blue-500" />
                                    Edit
                                </button>
                                <div className="h-px bg-slate-50 mx-1 my-0.5" />
                                <button 
                                    className="w-full px-3 py-1.5 text-left text-xs font-medium text-red-600 hover:bg-red-50 flex items-center gap-2"
                                    onClick={() => {
                                        setMenuOpenId(null);
                                        setConfirmDeleteId(item.id);
                                    }}
                                >
                                    <Trash2 size={12} className="text-red-500" />
                                    Delete
                                </button>
                            </div>
                        )}
                    </div>
                ))}
            </div>

            {/* sentinel for infinite scroll */}
            <div ref={observerTarget} className="h-4 flex justify-center">
                {isFetchingMore && (
                    <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                )}
            </div>

            {/* Delete Confirmation Modal */}
            {confirmDeleteId && createPortal(
                <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[2px] animate-in fade-in duration-200">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 border border-slate-100 animate-in zoom-in-95 duration-200">
                        <div className="w-12 h-12 bg-red-50 rounded-full flex items-center justify-center mb-4">
                            <AlertTriangle className="text-red-500" size={24} />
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
                                className="grow px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-xl text-sm font-bold shadow-md shadow-red-200 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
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
