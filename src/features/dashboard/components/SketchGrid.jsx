import { useState, useEffect, useRef, useCallback } from 'react';
import { MoreVertical, PenTool, ExternalLink, Trash2, Edit2, FileText, Plus, Image, BarChart2, ChevronDown, ChevronLeft, ChevronRight, Layers, Table, Search, Folder, FolderPlus, Move, Users, Share2 } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { deleteSketch, renameSketch, listSketches, listSharedWithMe, listFolders, moveSketch } from '@/services';
import { ConfirmDialog, useMessageBox } from '@/components/ui';
import { ShareModal } from '@/features/sharing';
import { createPortal } from 'react-dom';
import { CREATE_MENU } from '@/features/dashboard/navConfig';
import { createGraphProject } from '@/features/dashboard/createGraphProject';
import { useI18n } from '@/features/i18n';



/** Relative time formatter */
function relativeDate(dateStr) {
    if (!dateStr) return '';
    let normalized = dateStr;
    if (typeof dateStr === 'string' && !dateStr.endsWith('Z') && !dateStr.includes('+')) {
        normalized = dateStr + 'Z';
    }
    const parsedDate = new Date(normalized);
    const diff = Date.now() - parsedDate.getTime();
    
    const mins = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);
    if (mins < 2) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;
    return parsedDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Single sketch card — split-height per Stitch design spec */
function SketchCard({ item, onDelete, onMoveToFolder }) {
    const navigate = useNavigate();
    const { t } = useI18n();
    // Only "Shared with you" items carry `owner`/`permission` (see listSharedWithMe) --
    // that alone is enough to tell a shared card apart, no separate prop needed.
    const isShared = !!item.owner;
    const canManageSharing = !isShared || item.permission === 'EDIT';
    const [menuOpen, setMenuOpen] = useState(false);
    const [menuPos, setMenuPos] = useState(null);
    const [hovered, setHovered] = useState(false);
    const menuRef = useRef(null); // wraps the 3-dot button itself
    const menuPortalRef = useRef(null); // wraps the portalled dropdown content
    const [isEditingName, setIsEditingName] = useState(false);
    const [editName, setEditName] = useState(item.name);
    const [imageFailed, setImageFailed] = useState(false);
    const [shareOpen, setShareOpen] = useState(false);

    useEffect(() => {
        function handleClickOutside(e) {
            if (menuRef.current?.contains(e.target)) return;
            if (menuPortalRef.current?.contains(e.target)) return;
            setMenuOpen(false);
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // The dropdown is portalled to document.body (see below) so it can never be
    // clipped by an ancestor's `overflow` -- the scrollable card-grid container
    // was clipping the menu's top rows for any card near the top of the page,
    // since it always opened upward regardless of available space. Measuring the
    // trigger button and flipping direction here fixes that for every card.
    const MENU_WIDTH = 176;
    const toggleMenu = () => {
        if (menuOpen) { setMenuOpen(false); return; }
        const rect = menuRef.current.getBoundingClientRect();
        // Open (always) + Share (if allowed) + Rename/Move/Duplicate/Delete (if owned) --
        // rough per-row height is all this needs, since it only decides which side has room.
        const itemCount = 1 + (canManageSharing ? 1 : 0) + (isShared ? 0 : 4);
        const estimatedHeight = itemCount * 34 + 16;
        const openDown = rect.bottom + estimatedHeight <= window.innerHeight || rect.top < estimatedHeight;
        setMenuPos({
            left: Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8),
            top: openDown ? rect.bottom + 4 : undefined,
            bottom: openDown ? undefined : window.innerHeight - rect.top + 4,
        });
        setMenuOpen(true);
    };

    const handleRenameSubmit = async () => {
        if (!editName.trim() || editName.trim() === item.name) {
            setIsEditingName(false);
            setEditName(item.name);
            return;
        }
        try {
            const data = await renameSketch(item.id, editName.trim());
            item.name = data.name; // Optimistically update local item state
            setIsEditingName(false);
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
                border: hovered ? `1px solid ${brand.primary}` : '1px solid #E2E8F0',
                transition: 'box-shadow 0.18s, border-color 0.18s',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                position: 'relative',
            }}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onClick={() => {
                if (item.type === 4) {
                    if (item.graphCount > 0) {
                        navigate(`/analysis?projectId=${item.id}&view=graph`);
                    } else {
                        navigate(`/analysis?projectId=${item.id}`);
                    }
                } else {
                    const path = item.type === 3 ? '/poster' : '/illustration';
                    navigate(`${path}?id=${item.id}`);
                }
            }}
        >
            {/* Category badge */}
            <div style={{
                position: 'absolute',
                top: '10px',
                left: '10px',
                width: '24px',
                height: '24px',
                borderRadius: '6px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 10,
                boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
                background: item.type === 4 ? '#0D9488' : (item.type === 3 ? '#7C3AED' : '#2563EB'),
            }}
                title={item.type === 4 ? t('nav.graph') : (item.type === 3 ? t('common.poster') : t('nav.illustration'))}
            >
                {item.type === 4 ? (
                    <BarChart2 size={12} color="white" />
                ) : item.type === 3 ? (
                    <Image size={12} color="white" />
                ) : (
                    <PenTool size={12} color="white" />
                )}
            </div>

            {/* Preview area */}
            <div style={{
                height: '140px',
                background: item.type === 4 ? '#FFFFFF' : ((item.thumbnailUrl) ? 'transparent' : dashboard.cardPreviewBg),
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                borderTopLeftRadius: dashboard.cardRadius,
                borderTopRightRadius: dashboard.cardRadius,
                flexShrink: 0,
                padding: item.type === 4 ? '12px 12px 0px 12px' : '0',
                boxSizing: 'border-box',
            }}>
                {item.type === 4 ? (
                    <svg width="100%" height="100%" viewBox="0 0 240 140" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ display: 'block', width: '100%', height: '100%', borderRadius: '8px', overflow: 'hidden' }}>
                        <defs>
                            <linearGradient id={`bgGrad-${item.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
                                <stop offset="0%" stopColor="#0B1D14" />
                                <stop offset="60%" stopColor="#1B3D2F" />
                                <stop offset="100%" stopColor="#2E694E" />
                            </linearGradient>
                            <linearGradient id={`curveGrad-${item.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
                                <stop offset="0%" stopColor="#3b82f6" />
                                <stop offset="50%" stopColor="#10b981" />
                                <stop offset="100%" stopColor="#34d399" />
                            </linearGradient>
                            <linearGradient id={`glassGrad-${item.id}`} x1="0%" y1="0%" x2="0%" y2="100%">
                                <stop offset="0%" stopColor="rgba(255, 255, 255, 0.16)" />
                                <stop offset="100%" stopColor="rgba(255, 255, 255, 0.02)" />
                            </linearGradient>
                            <filter id={`glow-${item.id}`} x="-20%" y="-20%" width="140%" height="140%">
                                <feGaussianBlur stdDeviation="3.5" result="blur" />
                                <feMerge>
                                    <feMergeNode in="blur" />
                                    <feMergeNode in="SourceGraphic" />
                                </feMerge>
                            </filter>
                        </defs>

                        {/* Overall rounded white background for the SVG */}
                        <rect width="240" height="140" fill="#FFFFFF" rx="8" ry="8" />

                        {/* Left Variables Sidebar Mock */}
                        <rect x="8" y="12" width="36" height="116" rx="5" fill="#F3F4F6" stroke="#E5E7EB" strokeWidth="0.5" />
                        <circle cx="26" cy="24" r="5" fill="#3b82f6" />
                        <circle cx="26" cy="40" r="4.5" fill="#10b981" />
                        <circle cx="26" cy="56" r="4.5" fill="#f59e0b" />
                        <line x1="14" y1="74" x2="38" y2="74" stroke="#D1D5DB" strokeWidth="1" strokeLinecap="round" />
                        <line x1="14" y1="86" x2="32" y2="86" stroke="#E5E7EB" strokeWidth="1" strokeLinecap="round" />
                        <line x1="14" y1="98" x2="36" y2="98" stroke="#E5E7EB" strokeWidth="1" strokeLinecap="round" />

                        {/* Bottom Subsheets Mock */}
                        <rect x="52" y="104" width="180" height="24" rx="5" fill="#F3F4F6" stroke="#E5E7EB" strokeWidth="0.5" />
                        <rect x="58" y="109" width="36" height="14" rx="3" fill="#2D4A3E" />
                        <line x1="64" y1="116" x2="88" y2="116" stroke="#FFFFFF" strokeWidth="1" strokeLinecap="round" />
                        <rect x="100" y="109" width="30" height="14" rx="3" fill="#E5E7EB" />
                        <rect x="136" y="109" width="32" height="14" rx="3" fill="#E5E7EB" />

                        {/* Main Graph Card/Canvas (Vibrant Emerald Gradient!) */}
                        <rect x="52" y="12" width="180" height="84" rx="6" fill={`url(#bgGrad-${item.id})`} stroke="#1B3D2F" strokeWidth="0.5" />

                        {/* Abstract Grid Lines inside the graph card */}
                        <g stroke="rgba(255, 255, 255, 0.04)" strokeWidth="0.75">
                            <line x1="72" y1="12" x2="72" y2="96" />
                            <line x1="92" y1="12" x2="92" y2="96" />
                            <line x1="112" y1="12" x2="112" y2="96" />
                            <line x1="132" y1="12" x2="132" y2="96" />
                            <line x1="152" y1="12" x2="152" y2="96" />
                            <line x1="172" y1="12" x2="172" y2="96" />
                            <line x1="192" y1="12" x2="192" y2="96" />
                            <line x1="212" y1="12" x2="212" y2="96" />

                            <line x1="52" y1="30" x2="232" y2="30" />
                            <line x1="52" y1="48" x2="232" y2="48" />
                            <line x1="52" y1="66" x2="232" y2="66" />
                            <line x1="52" y1="84" x2="232" y2="84" />
                        </g>

                        {/* Columns / Bars backdrop inside graph card */}
                        <g fill="rgba(255, 255, 255, 0.08)">
                            <rect x="68" y="58" width="10" height="26" rx="2" />
                            <rect x="84" y="44" width="10" height="40" rx="2" />
                            <rect x="100" y="52" width="10" height="32" rx="2" fill="#34d399" fillOpacity="0.25" />
                            <rect x="116" y="32" width="10" height="52" rx="2" fill="#3b82f6" fillOpacity="0.25" />
                            <rect x="132" y="40" width="10" height="44" rx="2" />
                            <rect x="148" y="62" width="10" height="22" rx="2" />
                            <rect x="164" y="48" width="10" height="36" rx="2" />
                            <rect x="180" y="36" width="10" height="48" rx="2" />
                        </g>

                        {/* Glowing Curve */}
                        <path d="M 68 76 Q 84 54 100 46 T 132 34 T 164 54 T 196 30" stroke={`url(#curveGrad-${item.id})`} strokeWidth="3" fill="none" strokeLinecap="round" filter={`url(#glow-${item.id})`} />

                        {/* Markers */}
                        <circle cx="100" cy="46" r="3.5" fill="#ffffff" stroke="#10b981" strokeWidth="1.5" />
                        <circle cx="132" cy="34" r="3.5" fill="#ffffff" stroke="#3b82f6" strokeWidth="1.5" />
                        <circle cx="164" cy="54" r="3.5" fill="#ffffff" stroke="#3b82f6" strokeWidth="1.5" />

                        {/* Top right floating options mock inside graph card */}
                        <rect x="194" y="18" width="14" height="14" rx="3.5" fill="rgba(255, 255, 255, 0.12)" />
                        <path d="M198 22 H204 M198 25 H204 M198 28 H202" stroke="white" strokeWidth="1" strokeLinecap="round" />

                        <rect x="212" y="18" width="14" height="14" rx="3.5" fill="rgba(255, 255, 255, 0.12)" />
                        <circle cx="219" cy="25" r="2.5" stroke="white" strokeWidth="1" />
                    </svg>
                ) : (item.thumbnailUrl && !imageFailed) ? (
                    <img
                        src={item.thumbnailUrl}
                        alt={item.name}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        onError={() => setImageFailed(true)}
                    />
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                        {item.type === 3 ? (
                            <Image size={28} color={dashboard.emptyIcon} strokeWidth={1.5} />
                        ) : (
                            <PenTool size={28} color={dashboard.emptyIcon} strokeWidth={1.5} />
                        )}
                        <span style={{
                            fontFamily: 'Inter, sans-serif',
                            fontSize: '11px',
                            color: dashboard.emptyText,
                        }}>
                            {t('sketchGrid.noPreview')}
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
                    {isShared && (
                        <div style={{
                            display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px',
                            fontFamily: 'Inter, sans-serif', fontSize: '11px', color: dashboard.sectionSubtitle,
                            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        }}>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{t('sketchGrid.sharedBy', { name: item.owner.name })}</span>
                            <span style={{
                                flexShrink: 0, padding: '1px 6px', borderRadius: '100px', fontWeight: 600,
                                background: item.permission === 'EDIT' ? dashboard.searchBg : 'transparent',
                                border: item.permission === 'EDIT' ? 'none' : `1px solid ${brand.border}`,
                            }}>
                                {item.permission === 'EDIT' ? t('common.canEdit') : t('common.viewOnly')}
                            </span>
                        </div>
                    )}
                </div>

                {/* Share -- only shown on hover, next to the 3-dot menu (a one-click affordance
                    for the single most common secondary action, not buried in the menu alone).
                    Hidden for a VIEW-only shared item -- the backend requires owner-or-EDIT
                    access to manage a resource's shares, so this would just 403. */}
                {hovered && canManageSharing && (
                    <button
                        onClick={() => setShareOpen(true)}
                        title={t('common.share')}
                        style={{
                            background: 'none', border: 'none', cursor: 'pointer', padding: '4px',
                            borderRadius: '6px', display: 'flex', alignItems: 'center', flexShrink: 0,
                            transition: 'background 0.12s',
                        }}
                        onMouseEnter={e => e.currentTarget.style.background = dashboard.sidebarBg}
                        onMouseLeave={e => e.currentTarget.style.background = 'none'}
                    >
                        <Share2 size={15} color={brand.primary} />
                    </button>
                )}

                {/* 3-dot menu -- the dropdown itself is portalled below, not nested here,
                    so it can't be clipped by this card or the scrollable grid around it. */}
                <div ref={menuRef} style={{ position: 'relative', flexShrink: 0 }}>
                    <button
                        id={`card-menu-${item.id}`}
                        onClick={(e) => { e.stopPropagation(); toggleMenu(); }}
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
                </div>
            </div>

            {menuOpen && menuPos && createPortal(
                <div
                    ref={menuPortalRef}
                    onClick={(e) => e.stopPropagation()}
                    style={{
                        position: 'fixed',
                        top: menuPos.top,
                        bottom: menuPos.bottom,
                        left: menuPos.left,
                        background: dashboard.menuBg,
                        borderRadius: '10px',
                        boxShadow: dashboard.menuShadow,
                        width: `${MENU_WIDTH}px`,
                        overflow: 'hidden',
                        zIndex: 1000,
                        padding: '6px',
                    }}
                >
                    {[
                        { icon: ExternalLink, label: t('common.open'), action: () => {
                            const path = item.type === 3 ? '/poster' : '/illustration';
                            navigate(`${path}?id=${item.id}`);
                            setMenuOpen(false);
                        } },
                        canManageSharing && { icon: Share2, label: t('common.share'), action: () => { setMenuOpen(false); setShareOpen(true); } },
                        // Rename/Move are owner-only server-side -- hidden rather than shown-then-denied.
                        !isShared && { icon: Edit2, label: t('common.rename'), action: () => { setMenuOpen(false); setIsEditingName(true); } },
                        !isShared && { icon: Move, label: t('sketchGrid.moveToFolder'), action: () => { setMenuOpen(false); onMoveToFolder(item); } },
                        !isShared && { icon: FileText, label: t('common.duplicate'), action: () => setMenuOpen(false) },
                    ].filter(Boolean).map(m => (
                        <button key={m.label} onClick={m.action} style={contextMenuItemStyle(false)}
                            onMouseEnter={e => e.currentTarget.style.background = dashboard.sidebarBg}
                            onMouseLeave={e => e.currentTarget.style.background = 'none'}>
                            <m.icon size={13} color={brand.primary} />
                            <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '13px', color: brand.primary }}>{m.label}</span>
                        </button>
                    ))}
                    {/* Delete is owner-only server-side -- hidden for a shared item. */}
                    {!isShared && <>
                        <div style={{ height: '1px', background: `rgba(209, 213, 208, 0.5)`, margin: '4px 0' }} />
                        <button onClick={() => { onDelete?.(item.id, item.name); setMenuOpen(false); }} style={contextMenuItemStyle(true)}
                            onMouseEnter={e => e.currentTarget.style.background = dashboard.menuDangerBg}
                            onMouseLeave={e => e.currentTarget.style.background = 'none'}>
                            <Trash2 size={13} color={dashboard.menuDanger} />
                            <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '13px', color: dashboard.menuDanger }}>{t('common.delete')}</span>
                        </button>
                    </>}
                </div>,
                document.body
            )}

            {shareOpen && createPortal(
                <ShareModal
                    resourceType="SKETCH"
                    resourceId={item.id}
                    resourceName={item.name}
                    onClose={() => setShareOpen(false)}
                />,
                document.body
            )}
        </article>
    );
}

/** Empty state when user has no projects yet */
function EmptyState() {
    const navigate = useNavigate();
    const { t } = useI18n();
    const [menuOpen, setMenuOpen] = useState(false);
    const menuRef = useRef(null);

    useEffect(() => {
        function handleClickOutside(e) {
            if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const CREATE_ITEMS = CREATE_MENU;

    return (
        <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            flex: 1,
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
                    {t('sketchGrid.emptyTitle')}
                </p>
                <p style={{
                    margin: '6px 0 0',
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '13px',
                    color: dashboard.emptyText,
                }}>
                    {t('sketchGrid.emptySubtitle')}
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
                    <span>{t('sidebar.createNew')}</span>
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
                                            const project = await createGraphProject();
                                            navigate(`/analysis?projectId=${project.id}`);
                                        } catch (err) {
                                            console.error("Failed to create graph project:", err);
                                            alert(t('sidebar.createGraphFailed'));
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
                                title={item.comingSoon ? t('common.comingSoon') : undefined}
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
                                    {t(item.labelKey)}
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
                                        {t('common.soon')}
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
    const { t } = useI18n();
    const [searchParams, setSearchParams] = useSearchParams();
    const [items, setItems] = useState([]);
    const [folders, setFolders] = useState([]);
    const [movingSketch, setMovingSketch] = useState(null);
    const [pendingDelete, setPendingDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const { showMessage, MessageBoxPortal } = useMessageBox();
    const [initialLoading, setInitialLoading] = useState(true);
    const [isFetching, setIsFetching] = useState(false);
    const [error, setError] = useState(null);


    const activeFolderId = searchParams.get('folderId');
    const activeView = searchParams.get('view');
    const activeFolder = folders.find(f => f.id === activeFolderId);

    // Search, sort, and category filter states
    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');

    useEffect(() => {
        const handler = setTimeout(() => {
            setDebouncedSearchQuery(searchQuery);
        }, 300);
        return () => clearTimeout(handler);
    }, [searchQuery]);
    
    // Map URL parameter to internal activeCategory value (case-insensitive and supports singular/plural)
    const categoryParam = searchParams.get('category');
    const getActiveCategory = (param) => {
        if (!param) return 'all';
        const p = param.toLowerCase();
        if (p === 'illustrations' || p === 'illustration') return 'illustration';
        if (p === 'posters' || p === 'poster') return 'poster';
        if (p === 'graphs' || p === 'graph') return 'graph';
        return 'all';
    };
    const activeCategory = getActiveCategory(categoryParam);

    const handleCategoryChange = (categoryKey) => {
        const nextParams = new URLSearchParams(searchParams);
        if (categoryKey === 'all') {
            nextParams.delete('category');
        } else {
            // Map internal state keys to URL display names
            const displayNames = {
                illustration: 'Illustrations',
                poster: 'Posters',
                graph: 'Graphs'
            };
            nextParams.set('category', displayNames[categoryKey] || categoryKey);
        }
        setSearchParams(nextParams);
    };

    const [sortBy, setSortBy] = useState('lastOpened'); // 'lastOpened', 'lastModified', 'name', 'created'
    const [sortDirection, setSortDirection] = useState('desc'); // 'asc', 'desc'
    const [sortMenuOpen, setSortMenuOpen] = useState(false);
    const sortMenuRef = useRef(null);

    const [currentPage, setCurrentPage] = useState(0);
    const [hasMore, setHasMore] = useState(true);
    const isFetchingRef = useRef(false);
    const sentinelRef = useRef(null);

    const mapSortBy = (val) => {
        if (val === 'lastModified' || val === 'lastOpened') return 'updatedAt';
        if (val === 'created') return 'createdAt';
        if (val === 'name') return 'name';
        return 'updatedAt';
    };

    const fetchPage = useCallback(async (pageToFetch, isReset = false) => {
        if (isFetchingRef.current) return;
        isFetchingRef.current = true;
        setIsFetching(true);
        setError(null);
        if (pageToFetch === 0) {
            setInitialLoading(true);
        }
        
        const startTime = Date.now();
        try {
            const data = activeView === 'shared'
                ? await listSharedWithMe({ page: pageToFetch, size: 12, search: debouncedSearchQuery })
                : await listSketches({
                    page: pageToFetch,
                    size: 12,
                    sortBy: mapSortBy(sortBy),
                    sortDir: sortDirection,
                    search: debouncedSearchQuery,
                    category: activeCategory === 'all' ? '' : activeCategory,
                    folderId: activeFolderId || ''
                });

            // Enforce minimum delay of 500ms if pageToFetch === 0 (to show skeleton smoothly)
            if (pageToFetch === 0) {
                const duration = Date.now() - startTime;
                if (duration < 500) {
                    await new Promise(resolve => setTimeout(resolve, 500 - duration));
                }
            }

            if (isReset) {
                setItems(data.content || []);
            } else {
                setItems(prev => [...prev, ...(data.content || [])]);
            }
            setCurrentPage(data.number);
            setHasMore(!data.last);
        } catch (err) {
            setError(err.message);
        } finally {
            isFetchingRef.current = false;
            setIsFetching(false);
            setInitialLoading(false);
        }
    }, [debouncedSearchQuery, activeCategory, sortBy, sortDirection, activeFolderId, activeView]);

    // Reset Trigger on Filter/Search Change
    useEffect(() => {
        setItems([]);
        setCurrentPage(0);
        setHasMore(true);
        isFetchingRef.current = false;
        fetchPage(0, true);
    }, [debouncedSearchQuery, activeCategory, sortBy, sortDirection, activeFolderId, activeView]);

    const fetchFolders = async () => {
        try {
            const data = await listFolders();
            setFolders(data);
        } catch (err) {
            console.error('Failed to fetch folders:', err);
        }
    };

    const handleMoveSubmit = async (sketchId, folderIdVal) => {
        try {
            await moveSketch(sketchId, folderIdVal);
            setMovingSketch(null);
            fetchPage(0, true);
        } catch (err) {
            alert(err.message || t('sketchGrid.moveFailed'));
        }
    };

    useEffect(() => {
        fetchFolders();
    }, []);

    useEffect(() => {
        const handleUpdate = () => {
            fetchFolders();
            fetchPage(0, true);
        };
        window.addEventListener('folders-updated', handleUpdate);
        return () => window.removeEventListener('folders-updated', handleUpdate);
    }, [fetchPage]);

    // Intersection Observer for infinite scrolling
    useEffect(() => {
        const observer = new IntersectionObserver((entries) => {
            const first = entries[0];
            if (first.isIntersecting) {
                if (hasMore && !isFetchingRef.current) {
                    fetchPage(currentPage + 1, false);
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
    }, [hasMore, currentPage, fetchPage]);

    // Handle clicking outside sort menu
    useEffect(() => {
        function handleClickOutside(e) {
            if (sortMenuRef.current && !sortMenuRef.current.contains(e.target)) {
                setSortMenuOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Delete used to fire straight from the menu with no confirmation (ConfirmDialog was
    // imported here but never rendered), and swallowed every failure into console.error --
    // so a rejected delete looked exactly like nothing happening. The server returns 409
    // with a specific, actionable reason when the sketch is published as a template, and
    // deleteSketch() already throws that text: it just had nowhere to go.
    const requestDelete = useCallback((id, name) => {
        setPendingDelete({ id, name });
    }, []);

    const confirmDelete = useCallback(async () => {
        const target = pendingDelete;
        if (!target) return;
        setDeleting(true);
        // Optimistic removal, reverted by the refetch below if the server refuses.
        setItems(prev => prev.filter(i => i.id !== target.id));
        try {
            await deleteSketch(target.id);
            setPendingDelete(null);
        } catch (err) {
            showMessage({ type: 'error', message: err?.message || t('sketchGrid.delete.failed') });
            setPendingDelete(null);
            fetchPage(0, true);
        } finally {
            setDeleting(false);
        }
    }, [pendingDelete, fetchPage, showMessage, t]);

    // Helper for sorting labels
    function getSortLabel(sortVal) {
        switch (sortVal) {
            case 'lastModified': return t('sketchGrid.sort.lastModified');
            case 'name': return t('sketchGrid.sort.name');
            case 'created': return t('sketchGrid.sort.created');
            default: return t('sketchGrid.sort.lastOpened');
        }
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
                {t('sketchGrid.loadError', { error })}
            </div>
        );
    }

    if (activeView === 'shared' && items.length === 0 && !debouncedSearchQuery && !initialLoading) {
        return (
            <div style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                flex: 1,
                padding: '100px 32px',
                gap: '20px',
                background: '#FFFFFF',
                borderRadius: '16px',
                boxShadow: '0 4px 20px rgba(45, 74, 62, 0.02)',
                border: '1px solid #E2E8F0',
                textAlign: 'center',
            }}>
                <div style={{
                    width: '72px',
                    height: '72px',
                    borderRadius: '20px',
                    background: '#E8F5EF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                }}>
                    <Users size={32} color="#2F8F6A" strokeWidth={1.5} />
                </div>
                <div>
                    <h3 style={{
                        margin: 0,
                        fontFamily: 'Manrope, sans-serif',
                        fontWeight: 700,
                        fontSize: '18px',
                        color: brand.primary,
                    }}>{t('sketchGrid.noSharedFiles')}</h3>
                    <p style={{
                        margin: '8px 0 0',
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '13px',
                        color: '#64748B',
                        maxWidth: '320px',
                        lineHeight: '1.5',
                    }}>
                        {t('sketchGrid.noSharedFilesDescription')}
                    </p>
                </div>
            </div>
        );
    }

    if (activeView !== 'shared' && items.length === 0 && !activeFolderId && activeCategory === 'all' && !debouncedSearchQuery && !initialLoading) {
        return <EmptyState />;
    }

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', flex: 1, overflow: 'hidden' }}>
            {/* Folder / Shared-view Title Heading */}
            {activeView === 'shared' ? (
                <h2 style={{
                    margin: '0',
                    fontFamily: 'Manrope, sans-serif',
                    fontWeight: 700,
                    fontSize: '18px',
                    color: dashboard.sectionTitle,
                    letterSpacing: '-0.01em',
                }}>
                    {t('sketchGrid.sharedWithYou')}
                </h2>
            ) : activeFolder && (
                <h2 style={{
                    margin: '0',
                    fontFamily: 'Manrope, sans-serif',
                    fontWeight: 700,
                    fontSize: '18px',
                    color: dashboard.sectionTitle,
                    letterSpacing: '-0.01em',
                }}>
                    {activeFolder.name}
                </h2>
            )}

            {/* Search, Sort and Filter Toolbar */}
            <div style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                background: 'transparent',
            }}>
                {/* Search Bar and Sort Bar Row */}
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    width: '100%',
                }}>
                    {/* Search Input Box */}
                    <div style={{
                        position: 'relative',
                        flex: 1,
                        display: 'flex',
                        alignItems: 'center',
                    }}>
                        <Search size={16} color="#94A3B8" style={{ position: 'absolute', left: '14px' }} />
                        <input
                            type="text"
                            placeholder={t('sketchGrid.searchPlaceholder')}
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            style={{
                                width: '100%',
                                padding: '10px 14px 10px 40px',
                                fontSize: '13px',
                                fontFamily: 'Inter, sans-serif',
                                color: '#1E293B',
                                border: '1px solid #E2E8F0',
                                borderRadius: '10px',
                                outline: 'none',
                                background: '#FFFFFF',
                                transition: 'border-color 0.15s, box-shadow 0.15s',
                                boxSizing: 'border-box',
                            }}
                            onFocus={e => {
                                e.target.style.borderColor = brand.accent;
                                e.target.style.boxShadow = '0 0 0 3px rgba(47, 143, 106, 0.08)';
                            }}
                            onBlur={e => {
                                e.target.style.borderColor = '#E2E8F0';
                                e.target.style.boxShadow = 'none';
                            }}
                        />
                    </div>

                    {/* Sort Menu Dropdown */}
                    <div ref={sortMenuRef} style={{ position: 'relative' }}>
                        <button
                            onClick={() => setSortMenuOpen(v => !v)}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '10px 14px',
                                fontSize: '13px',
                                fontFamily: 'Inter, sans-serif',
                                fontWeight: 500,
                                color: '#475569',
                                background: '#FFFFFF',
                                border: '1px solid #E2E8F0',
                                borderRadius: '10px',
                                cursor: 'pointer',
                                transition: 'background-color 0.15s',
                                whiteSpace: 'nowrap',
                                boxSizing: 'border-box',
                            }}
                            onMouseEnter={e => e.currentTarget.style.background = '#F8FAFC'}
                            onMouseLeave={e => e.currentTarget.style.background = '#FFFFFF'}
                        >
                            <span>{getSortLabel(sortBy)}</span>
                            <ChevronDown size={14} color="#64748B" style={{ transform: sortMenuOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
                        </button>

                        {sortMenuOpen && (
                            <div style={{
                                position: 'absolute',
                                top: 'calc(100% + 6px)',
                                right: 0,
                                background: '#FFFFFF',
                                borderRadius: '10px',
                                boxShadow: '0 4px 20px rgba(0, 0, 0, 0.08), 0 2px 6px rgba(0, 0, 0, 0.04)',
                                border: '1px solid #E2E8F0',
                                minWidth: '160px',
                                overflow: 'hidden',
                                zIndex: 100,
                                padding: '6px',
                            }}>
                                {[
                                    { value: 'lastOpened', label: t('sketchGrid.sort.lastOpened') },
                                    { value: 'lastModified', label: t('sketchGrid.sort.lastModified') },
                                    { value: 'name', label: t('sketchGrid.sort.name') },
                                    { value: 'created', label: t('sketchGrid.sort.created') },
                                ].map(option => {
                                    const isSelected = sortBy === option.value;
                                    return (
                                        <button
                                            key={option.value}
                                            onClick={() => {
                                                setSortBy(option.value);
                                                setSortMenuOpen(false);
                                            }}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                width: '100%',
                                                background: isSelected ? '#E8F5EF' : 'none',
                                                border: 'none',
                                                cursor: 'pointer',
                                                padding: '8px 12px',
                                                borderRadius: '8px',
                                                textAlign: 'left',
                                                fontFamily: 'Inter, sans-serif',
                                                fontSize: '13px',
                                                fontWeight: isSelected ? 600 : 400,
                                                color: isSelected ? '#2D4A3E' : '#334155',
                                                transition: 'background-color 0.10s',
                                                boxSizing: 'border-box',
                                            }}
                                            onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = '#F1F5F9'; }}
                                            onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'none'; }}
                                        >
                                            <span>{option.label}</span>
                                            {isSelected && <span style={{ color: '#2F8F6A', fontWeight: 'bold', fontSize: '12px' }}>✓</span>}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Sort Direction Toggle Button */}
                    <button
                        onClick={() => setSortDirection(v => v === 'asc' ? 'desc' : 'asc')}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '10px',
                            background: '#FFFFFF',
                            border: '1px solid #E2E8F0',
                            borderRadius: '10px',
                            cursor: 'pointer',
                            transition: 'background-color 0.15s',
                            boxSizing: 'border-box',
                        }}
                        onMouseEnter={e => e.currentTarget.style.background = '#F8FAFC'}
                        onMouseLeave={e => e.currentTarget.style.background = '#FFFFFF'}
                        title={sortDirection === 'asc' ? t('sketchGrid.sortAscending') : t('sketchGrid.sortDescending')}
                    >
                        {sortDirection === 'asc' ? (
                            <svg className="w-4 h-4 text-slate-500" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" style={{ width: '16px', height: '16px' }}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M5 10l7-7m0 0l7 7m-7-7v18" />
                            </svg>
                        ) : (
                            <svg className="w-4 h-4 text-slate-500" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" style={{ width: '16px', height: '16px' }}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                            </svg>
                        )}
                    </button>
                </div>

                {/* Categories Tab Row -- not applicable to the flat "Shared with you" listing */}
                {activeView !== 'shared' && <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    flexWrap: 'wrap',
                }}>
                    {[
                        { id: 'all', label: t('sketchGrid.category.all') },
                        { id: 'illustration', label: t('sketchGrid.category.illustrations') },
                        { id: 'poster', label: t('sketchGrid.category.posters') },
                        { id: 'graph', label: t('sketchGrid.category.graphs') },
                    ].map(cat => {
                        const isActive = activeCategory === cat.id;
                        return (
                            <button
                                key={cat.id}
                                onClick={() => handleCategoryChange(cat.id)}
                                style={{
                                    padding: '6px 14px',
                                    fontSize: '12px',
                                    fontFamily: 'Inter, sans-serif',
                                    fontWeight: 500,
                                    borderRadius: '100px',
                                    border: isActive ? `1.5px solid ${brand.accent}` : '1.5px solid #E2E8F0',
                                    background: isActive ? '#E8F5EF' : '#FFFFFF',
                                    color: isActive ? '#2D4A3E' : '#64748B',
                                    cursor: 'pointer',
                                    transition: 'all 0.15s',
                                    boxSizing: 'border-box',
                                }}
                                onMouseEnter={e => {
                                    if (!isActive) {
                                        e.currentTarget.style.borderColor = '#CBD5E1';
                                        e.currentTarget.style.color = '#475569';
                                    }
                                }}
                                onMouseLeave={e => {
                                    if (!isActive) {
                                        e.currentTarget.style.borderColor = '#E2E8F0';
                                        e.currentTarget.style.color = '#64748B';
                                    }
                                }}
                            >
                                {cat.label}
                            </button>
                        );
                    })}
                </div>}
            </div>

            {/* Grid Container */}
            <div style={{
                flex: 1,
                overflowY: 'auto',
                paddingRight: '6px',
                marginRight: '-6px',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
            }}>
                {initialLoading ? (
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                        gap: '16px',
                        animation: 'fadeIn 0.2s ease-out forwards',
                    }}>
                        {[...Array(4)].map((_, i) => (
                            <div key={`skeleton-initial-${i}`} style={{
                                width: '220px',
                                height: '196px',
                                borderRadius: dashboard.cardRadius,
                                background: dashboard.cardPreviewBg,
                                animation: 'pulse 1.5s ease-in-out infinite',
                            }} />
                        ))}
                        <style>{`
                            @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }
                            @keyframes fadeIn {
                                from { opacity: 0; transform: translateY(8px); }
                                to { opacity: 1; transform: translateY(0); }
                            }
                        `}</style>
                    </div>
                ) : items.length === 0 ? (
                    activeFolderId ? (
                        <div style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flex: 1,
                            padding: '80px 32px',
                            gap: '16px',
                            background: '#F8FAFC',
                            border: '1.5px dashed #E2E8F0',
                            borderRadius: '12px',
                            textAlign: 'center',
                            animation: 'fadeIn 0.35s ease-out forwards',
                        }}>
                            <div style={{
                                width: '64px',
                                height: '64px',
                                borderRadius: '16px',
                                background: '#E2E8F0',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}>
                                <Folder size={28} color="#94A3B8" strokeWidth={1.5} />
                            </div>
                            <div>
                                <p style={{
                                    margin: 0,
                                    fontFamily: 'Manrope, sans-serif',
                                    fontWeight: 600,
                                    fontSize: '16px',
                                    color: '#334155',
                                }}>{t('sketchGrid.folderEmpty')}</p>
                                <p style={{
                                    margin: '6px 0 0',
                                    fontFamily: 'Inter, sans-serif',
                                    fontSize: '13px',
                                    color: '#64748B',
                                 }}>{t('sketchGrid.folderEmptyDescription')}</p>
                            </div>
                        </div>
                    ) : (
                        <div style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flex: 1,
                            padding: '48px 16px',
                            border: '1.5px dashed #E2E8F0',
                            borderRadius: '12px',
                            background: '#F8FAFC',
                            color: '#64748B',
                            textAlign: 'center',
                            animation: 'fadeIn 0.35s ease-out forwards',
                        }}>
                            <p style={{ margin: 0, fontWeight: 600, fontSize: '14px', color: '#334155' }}>{t('sketchGrid.noFilesFound')}</p>
                            <p style={{ margin: '4px 0 0', fontSize: '12px' }}>{t('sketchGrid.noFilesFoundDescription')}</p>
                        </div>
                    )
                ) : (
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                        gap: '16px',
                        animation: 'fadeIn 0.35s ease-out forwards',
                    }}>
                        {items.map(item => (
                            <SketchCard key={item.id} item={item} onDelete={requestDelete} onMoveToFolder={setMovingSketch} />
                        ))}
                        {isFetching && [...Array(4)].map((_, i) => (
                            <div key={`skeleton-${i}`} style={{
                                width: '220px',
                                height: '196px',
                                borderRadius: dashboard.cardRadius,
                                background: dashboard.cardPreviewBg,
                                animation: 'pulse 1.5s ease-in-out infinite',
                                opacity: 0.7,
                                transition: 'opacity 0.5s ease-out',
                            }} />
                        ))}
                    </div>
                )}

                {/* Sentinel for infinite scroll */}
                <div ref={sentinelRef} id="grid-sentinel" style={{ height: '10px', width: '100%', flexShrink: 0 }} />
            </div>

            {/* Move to folder Modal */}
            {movingSketch && createPortal(
                <div style={{
                    position: 'fixed',
                    inset: 0,
                    background: 'rgba(0, 0, 0, 0.4)',
                    backdropFilter: 'blur(4px)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 1000,
                }} onClick={() => setMovingSketch(null)}>
                    <div style={{
                        background: '#FFFFFF',
                        borderRadius: '16px',
                        width: '380px',
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                        padding: '24px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '16px',
                    }} onClick={e => e.stopPropagation()}>
                        <div>
                            <h3 style={{
                                margin: 0,
                                fontFamily: 'Manrope, sans-serif',
                                fontWeight: 700,
                                fontSize: '16px',
                                color: brand.primary,
                            }}>{t('sketchGrid.moveModal.title')}</h3>
                            <p style={{
                                margin: '4px 0 0',
                                fontFamily: 'Inter, sans-serif',
                                fontSize: '12px',
                                color: '#64748B',
                            }}>
                                {t('sketchGrid.moveModal.prompt', { name: movingSketch.name })}
                            </p>
                        </div>

                        {/* Folder selection list */}
                        <div style={{
                            maxHeight: '220px',
                            overflowY: 'auto',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '6px',
                            border: '1px solid #E2E8F0',
                            borderRadius: '10px',
                            padding: '6px',
                        }}>
                            {/* Root Option */}
                            <button
                                id="move-folder-root"
                                onClick={() => handleMoveSubmit(movingSketch.id, null)}
                                style={moveModalItemStyle(movingSketch.folderId === null)}
                            >
                                <Folder size={14} color="#64748B" />
                                <span style={{ flex: 1 }}>{t('sketchGrid.moveModal.rootOption')}</span>
                                {movingSketch.folderId === null && <span style={{ color: '#2F8F6A', fontWeight: 'bold' }}>✓</span>}
                            </button>

                            {folders.map(f => {
                                const isCurrent = movingSketch.folderId === f.id;
                                return (
                                    <button
                                        key={f.id}
                                        id={`move-folder-item-${f.id}`}
                                        onClick={() => handleMoveSubmit(movingSketch.id, f.id)}
                                        style={moveModalItemStyle(isCurrent)}
                                    >
                                        <Folder size={14} color="#2F8F6A" />
                                        <span style={{
                                            flex: 1,
                                            textOverflow: 'ellipsis',
                                            overflow: 'hidden',
                                            whiteSpace: 'nowrap',
                                            textAlign: 'left',
                                        }}>{f.name}</span>
                                        {isCurrent && <span style={{ color: '#2F8F6A', fontWeight: 'bold' }}>✓</span>}
                                    </button>
                                );
                            })}
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                            <button
                                onClick={() => setMovingSketch(null)}
                                style={{
                                    padding: '8px 16px',
                                    border: '1px solid #E2E8F0',
                                    borderRadius: '8px',
                                    background: '#FFFFFF',
                                    cursor: 'pointer',
                                    fontSize: '13px',
                                    fontFamily: 'Inter, sans-serif',
                                    color: brand.primary,
                                }}
                            >
                                {t('common.cancel')}
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            <ConfirmDialog
                visible={Boolean(pendingDelete)}
                variant="danger"
                title={t('sketchGrid.delete.title')}
                message={t('sketchGrid.delete.message', { name: pendingDelete?.name || '' })}
                saving={deleting}
                onBackdropClick={() => { if (!deleting) setPendingDelete(null); }}
                actions={[
                    { label: t('common.cancel'), onClick: () => setPendingDelete(null), disabled: deleting },
                    {
                        label: deleting ? t('sketchGrid.delete.deleting') : t('sketchGrid.delete.confirm'),
                        onClick: confirmDelete,
                        variant: 'danger',
                        disabled: deleting,
                    },
                ]}
            />
            <MessageBoxPortal />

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

const moveModalItemStyle = (isCurrent) => ({
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    width: '100%',
    background: isCurrent ? '#E8F5EF' : 'none',
    border: 'none',
    cursor: 'pointer',
    padding: '10px 12px',
    borderRadius: '8px',
    textAlign: 'left',
    fontFamily: 'Inter, sans-serif',
    fontSize: '13px',
    fontWeight: isCurrent ? 600 : 400,
    color: isCurrent ? '#2D4A3E' : '#334155',
    transition: 'background-color 0.1s',
    boxSizing: 'border-box',
});

