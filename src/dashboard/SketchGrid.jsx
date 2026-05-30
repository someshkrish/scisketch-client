import { useState, useEffect, useRef, useCallback } from 'react';
import { MoreVertical, PenTool, ExternalLink, Trash2, Edit2, FileText, Plus, Image, BarChart2, ChevronDown, Layers, Table } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';
import { useNavigate } from 'react-router-dom';
import { deleteSketch } from '@/sketch';

/** Relative time formatter */
function relativeDate(dateStr) {
    if (!dateStr) return '';
    const diff = Date.now() - new Date(dateStr).getTime();

    console.log("DATE: ", Date.now(), new Date(dateStr).getTime());
    
    const mins = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);
    if (mins < 2) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;
    return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Single sketch card — split-height per Stitch design spec */
function SketchCard({ item, onDelete }) {
    const navigate = useNavigate();
    const [menuOpen, setMenuOpen] = useState(false);
    const [hovered, setHovered] = useState(false);
    const menuRef = useRef(null);
    const [isEditingName, setIsEditingName] = useState(false);
    const [editName, setEditName] = useState(item.name);

    useEffect(() => {
        function handleClickOutside(e) {
            if (menuRef.current && !menuRef.current.contains(e.target)) {
                setMenuOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleRenameSubmit = async () => {
        if (!editName.trim() || editName.trim() === item.name) {
            setIsEditingName(false);
            setEditName(item.name);
            return;
        }
        try {
            const res = await fetch(`/api/sketch/v1/${item.id}/rename`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: editName.trim() })
            });
            if (res.ok) {
                const data = await res.json();
                item.name = data.name; // Optimistically update local item state
                setIsEditingName(false);
            } else {
                console.error("Rename failed");
                setEditName(item.name);
                setIsEditingName(false);
            }
        } catch (err) {
            console.error(err);
            setEditName(item.name);
            setIsEditingName(false);
        }
    };


    return (
        <article
            style={{
                borderRadius: dashboard.cardRadius,
                background: dashboard.cardInfoBg,
                boxShadow: hovered ? dashboard.cardHoverShadow : dashboard.cardShadow,
                transition: 'box-shadow 0.18s, transform 0.18s',
                transform: hovered ? 'translateY(-2px)' : 'none',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
            }}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onClick={() => {
                if (item.type === 4) {
                    navigate(`/analysis?projectId=${item.id}`);
                } else {
                    const path = item.type === 3 ? '/poster' : '/illustration';
                    navigate(`${path}?id=${item.id}`);
                }
            }}
        >
            {/* Preview area */}
            <div style={{
                height: '140px',
                background: item.thumbnailUrl ? 'transparent' : dashboard.cardPreviewBg,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                borderTopLeftRadius: dashboard.cardRadius,
                borderTopRightRadius: dashboard.cardRadius,
                flexShrink: 0,
            }}>
                {item.thumbnailUrl ? (
                    <img
                        src={item.thumbnailUrl}
                        alt={item.name}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        onError={e => { e.currentTarget.style.display = 'none'; }}
                    />
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                        {item.type === 4 ? (
                            <Table size={28} color={brand.primary} strokeWidth={1.5} />
                        ) : item.type === 3 ? (
                            <Image size={28} color={dashboard.emptyIcon} strokeWidth={1.5} />
                        ) : (
                            <PenTool size={28} color={dashboard.emptyIcon} strokeWidth={1.5} />
                        )}
                        <span style={{
                            fontFamily: 'Inter, sans-serif',
                            fontSize: '11px',
                            color: dashboard.emptyText,
                        }}>
                            No preview
                        </span>
                    </div>
                )}
            </div>

            {/* Info area */}
            <div style={{
                padding: '12px 14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                background: dashboard.cardInfoBg,
                borderBottomLeftRadius: dashboard.cardRadius,
                borderBottomRightRadius: dashboard.cardRadius,
            }}
                onClick={e => e.stopPropagation()}
            >
                <div style={{ overflow: 'hidden', flex: 1 }}>
                    <div style={{ minHeight: '26px', display: 'flex', alignItems: 'center' }}>
                        {isEditingName ? (
                            <input
                                autoFocus
                                value={editName}
                                onChange={e => setEditName(e.target.value)}
                                onBlur={handleRenameSubmit}
                                onKeyDown={e => {
                                    if (e.key === 'Enter') handleRenameSubmit();
                                    if (e.key === 'Escape') { setIsEditingName(false); setEditName(item.name); }
                                }}
                                style={{
                                    margin: 0,
                                    fontFamily: 'Manrope, sans-serif',
                                    fontWeight: 600,
                                    fontSize: '13px',
                                    color: dashboard.sectionTitle,
                                    border: `1px solid ${brand.primary}`,
                                    outline: 'none',
                                    backgroundColor: 'transparent',
                                    borderRadius: '4px',
                                    padding: '2px 4px',
                                    width: '100%',
                                    boxSizing: 'border-box'
                                }}
                                onClick={e => e.stopPropagation()}
                            />
                        ) : (
                            <p style={{
                                margin: 0,
                                fontFamily: 'Manrope, sans-serif',
                                fontWeight: 600,
                                fontSize: '13px',
                                color: dashboard.sectionTitle,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                width: '100%'
                            }}>
                                {item.name}
                            </p>
                        )}
                    </div>
                    <p style={{
                        margin: '2px 0 0',
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '11px',
                        color: dashboard.sidebarInactiveText,
                    }}>
                        Opened {relativeDate(item.updatedAt)}
                    </p>
                </div>

                {/* 3-dot menu */}
                <div ref={menuRef} style={{ position: 'relative', flexShrink: 0 }}>
                    <button
                        id={`card-menu-${item.id}`}
                        onClick={() => setMenuOpen(v => !v)}
                        style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            padding: '4px',
                            borderRadius: '6px',
                            display: 'flex',
                            alignItems: 'center',
                            transition: 'background 0.12s',
                        }}
                        onMouseEnter={e => e.currentTarget.style.background = dashboard.sidebarBg}
                        onMouseLeave={e => e.currentTarget.style.background = 'none'}
                    >
                        <MoreVertical size={15} color={dashboard.sidebarInactiveText} />
                    </button>

                    {menuOpen && (
                        <div style={{
                            position: 'absolute',
                            bottom: 'calc(100% + 4px)',
                            right: 0,
                            background: dashboard.menuBg,
                            borderRadius: '10px',
                            boxShadow: dashboard.menuShadow,
                            minWidth: '160px',
                            overflow: 'hidden',
                            zIndex: 400,
                            padding: '6px',
                        }}>
                            {[
                                { icon: ExternalLink, label: 'Open', action: () => { 
                                    const path = item.type === 3 ? '/poster' : '/illustration';
                                    navigate(`${path}?id=${item.id}`); 
                                    setMenuOpen(false); 
                                } },
                                { icon: Edit2, label: 'Rename', action: () => { setMenuOpen(false); setIsEditingName(true); } },
                                { icon: FileText, label: 'Duplicate', action: () => setMenuOpen(false) },
                            ].map(m => (
                                <button key={m.label} onClick={m.action} style={contextMenuItemStyle(false)}
                                    onMouseEnter={e => e.currentTarget.style.background = dashboard.sidebarBg}
                                    onMouseLeave={e => e.currentTarget.style.background = 'none'}>
                                    <m.icon size={13} color={brand.primary} />
                                    <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '13px', color: brand.primary }}>{m.label}</span>
                                </button>
                            ))}
                            <div style={{ height: '1px', background: `rgba(209, 213, 208, 0.5)`, margin: '4px 0' }} />
                            <button onClick={() => { onDelete?.(item.id); setMenuOpen(false); }} style={contextMenuItemStyle(true)}
                                onMouseEnter={e => e.currentTarget.style.background = dashboard.menuDangerBg}
                                onMouseLeave={e => e.currentTarget.style.background = 'none'}>
                                <Trash2 size={13} color={dashboard.menuDanger} />
                                <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '13px', color: dashboard.menuDanger }}>Delete</span>
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </article>
    );
}

/** Empty state when user has no projects yet */
function EmptyState() {
    const navigate = useNavigate();
    const [menuOpen, setMenuOpen] = useState(false);
    const menuRef = useRef(null);

    useEffect(() => {
        function handleClickOutside(e) {
            if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const CREATE_ITEMS = [
        { id: 'illustration', icon: PenTool,   label: 'Illustration',  path: '/illustration' },
        { id: 'poster',       icon: Image,     label: 'Poster Builder', path: '/poster' },
        { id: 'graph',        icon: BarChart2, label: 'Graph',          path: '/graph' },
    ];

    return (
        <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '80px 32px',
            gap: '16px',
        }}>
            {/* Icon */}
            <div style={{
                width: '64px',
                height: '64px',
                borderRadius: '16px',
                background: dashboard.cardPreviewBg,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
            }}>
                <Layers size={28} color={dashboard.emptyIcon} strokeWidth={1.5} />
            </div>

            {/* Text */}
            <div style={{ textAlign: 'center' }}>
                <p style={{
                    margin: 0,
                    fontFamily: 'Manrope, sans-serif',
                    fontWeight: 600,
                    fontSize: '16px',
                    color: dashboard.sectionTitle,
                }}>
                    Nothing here yet
                </p>
                <p style={{
                    margin: '6px 0 0',
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '13px',
                    color: dashboard.emptyText,
                }}>
                    Create something to get started.
                </p>
            </div>

            {/* Create New dropdown — mirrors sidebar button */}
            <div ref={menuRef} style={{ position: 'relative' }}>
                <button
                    id="empty-state-create-btn"
                    onClick={() => setMenuOpen(v => !v)}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        background: `linear-gradient(135deg, ${dashboard.createBtnGradientStart}, ${dashboard.createBtnGradientEnd})`,
                        color: dashboard.createBtnText,
                        border: 'none',
                        cursor: 'pointer',
                        borderRadius: '8px',
                        padding: '10px 16px',
                        fontFamily: 'Manrope, sans-serif',
                        fontWeight: 600,
                        fontSize: '13px',
                        letterSpacing: '-0.01em',
                        transition: 'opacity 0.15s',
                    }}
                >
                    <Plus size={15} strokeWidth={2.5} />
                    <span>Create New</span>
                    <ChevronDown
                        size={13}
                        style={{
                            opacity: 0.75,
                            transform: menuOpen ? 'rotate(180deg)' : 'none',
                            transition: 'transform 0.18s',
                        }}
                    />
                </button>

                {menuOpen && (
                    <div style={{
                        position: 'absolute',
                        top: 'calc(100% + 6px)',
                        left: '50%',
                        transform: 'translateX(-50%)',
                        background: '#FFFFFF',
                        borderRadius: '10px',
                        boxShadow: dashboard.menuShadow,
                        minWidth: '190px',
                        zIndex: 400,
                        padding: '6px',
                    }}>
                        {CREATE_ITEMS.map(item => (
                            <button
                                key={item.id}
                                id={`empty-create-${item.id}`}
                                onClick={async () => {
                                    if (item.comingSoon) return;
                                    setMenuOpen(false);
                                    if (item.id === 'graph') {
                                        try {
                                            const response = await fetch('/api/sketch/v1/create', {
                                                method: 'POST',
                                                headers: { 'Content-Type': 'application/json' },
                                                body: JSON.stringify({ name: 'Untitled Graph', type: 4 })
                                            });
                                            if (response.ok) {
                                                const project = await response.json();
                                                navigate(`/graph?id=${project.id}`);
                                            } else {
                                                navigate(item.path);
                                            }
                                        } catch (err) {
                                            console.error("Failed to create graph project:", err);
                                            navigate(item.path);
                                        }
                                    } else {
                                        navigate(item.path);
                                    }
                                }}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '10px',
                                    width: '100%',
                                    background: 'none',
                                    border: 'none',
                                    cursor: item.comingSoon ? 'default' : 'pointer',
                                    borderRadius: '8px',
                                    padding: '8px 10px',
                                    textAlign: 'left',
                                    opacity: item.comingSoon ? 0.55 : 1,
                                    transition: 'background 0.12s',
                                }}
                                onMouseEnter={e => { if (!item.comingSoon) e.currentTarget.style.background = dashboard.sidebarBg; }}
                                onMouseLeave={e => e.currentTarget.style.background = 'none'}
                                title={item.comingSoon ? 'Coming soon' : undefined}
                            >
                                <span style={{
                                    width: '28px',
                                    height: '28px',
                                    borderRadius: '6px',
                                    background: dashboard.sidebarActiveBg,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0,
                                }}>
                                    <item.icon size={14} color={brand.primary} />
                                </span>
                                <span style={{
                                    fontFamily: 'Inter, sans-serif',
                                    fontSize: '13px',
                                    fontWeight: 500,
                                    color: brand.primary,
                                    flex: 1,
                                }}>
                                    {item.label}
                                </span>
                                {item.comingSoon && (
                                    <span style={{
                                        fontFamily: 'Inter, sans-serif',
                                        fontSize: '10px',
                                        fontWeight: 600,
                                        color: dashboard.chipText,
                                        background: dashboard.chipBg,
                                        borderRadius: '100px',
                                        padding: '2px 7px',
                                        flexShrink: 0,
                                    }}>
                                        Soon
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}


/** Main grid component — fetches and renders sketch cards */
export default function SketchGrid() {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const fetchSketches = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch('/api/sketch/v1/list', { credentials: 'include' });
            if (!res.ok) throw new Error(`Server error ${res.status}`);
            const data = await res.json();
            setItems(data);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchSketches();
    }, [fetchSketches]);

    const handleDelete = useCallback(async (id) => {
        // Optimistic remove
        setItems(prev => prev.filter(i => i.id !== id));
        try {
            await deleteSketch(id);
        } catch (err) {
            console.error('Delete failed:', err);
            // On failure restore by re-fetching
            fetchSketches();
        }
    }, [fetchSketches]);

    if (loading) {
        return (
            <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                {[...Array(4)].map((_, i) => (
                    <div key={i} style={{
                        width: '220px',
                        height: '196px',
                        borderRadius: dashboard.cardRadius,
                        background: dashboard.cardPreviewBg,
                        animation: 'pulse 1.5s ease-in-out infinite',
                    }} />
                ))}
                <style>{`@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }`}</style>
            </div>
        );
    }

    if (error) {
        return (
            <div style={{
                padding: '20px 24px',
                borderRadius: '8px',
                background: '#FEF2F2',
                color: dashboard.menuDanger,
                fontFamily: 'Inter, sans-serif',
                fontSize: '13px',
            }}>
                Could not load your files — {error}
            </div>
        );
    }

    if (items.length === 0) {
        return <EmptyState />;
    }

    return (
        <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: '16px',
        }}>
            {items.map(item => (
                <SketchCard key={item.id} item={item} onDelete={handleDelete} />
            ))}
        </div>
    );
}

const contextMenuItemStyle = (danger) => ({
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    width: '100%',
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    padding: '8px 10px',
    borderRadius: '6px',
    textAlign: 'left',
    transition: 'background 0.12s',
});
