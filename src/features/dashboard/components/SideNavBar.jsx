import { useState, useRef, useEffect } from 'react';
import {
    FolderOpen, Users, Clock, Archive,
    Plus, Folder, ChevronRight, ChevronLeft, ChevronDown,
    MoreVertical, Edit2, Trash2, Share2
} from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { listFolders, createFolder, renameFolder, deleteFolder, listSharedFolders } from '@/services';
import { ConfirmDialog } from '@/components/ui';
import { useAuth } from '@/features/auth';
import { useOrganization } from '@/features/organization';
import { ShareModal } from '@/features/sharing';
import { FOOTER_ITEMS, ORG_MANAGE_ITEMS, ADMIN_FOOTER_ITEMS, CREATE_MENU } from '@/features/dashboard/navConfig';
import { createGraphProject } from '@/features/dashboard/createGraphProject';
import { useI18n } from '@/features/i18n';

import { createPortal } from 'react-dom';

export default function SideNavBar() {
    const navigate = useNavigate();
    const location = useLocation();
    const { profile } = useAuth();
    const { canManageOrg } = useOrganization();
    const { t } = useI18n();
    const footerItems = [
        ...FOOTER_ITEMS,
        ...(canManageOrg ? ORG_MANAGE_ITEMS : []),
        ...(profile?.role === 'ADMIN' ? ADMIN_FOOTER_ITEMS : []),
    ];
    const [searchParams, setSearchParams] = useSearchParams();
    const [createOpen, setCreateOpen] = useState(false);
    const [collapsed, setCollapsed] = useState(false);
    const [folders, setFolders] = useState([]);
    const [sharedFolders, setSharedFolders] = useState([]);
    const [createdCategoryOpen, setCreatedCategoryOpen] = useState(true);
    const [sharedCategoryOpen, setSharedCategoryOpen] = useState(true);
    const createRef = useRef(null);

    const [hoveredFolderId, setHoveredFolderId] = useState(null);
    const [activeMenuFolderId, setActiveMenuFolderId] = useState(null);
    const [showRenameModal, setShowRenameModal] = useState(false);
    const [renameFolderName, setRenameFolderName] = useState('');
    const [selectedFolderForAction, setSelectedFolderForAction] = useState(null);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [shareFolderTarget, setShareFolderTarget] = useState(null);
    const menuRef = useRef(null);

    const activeView = searchParams.get('view');
    const activeFolderId = searchParams.get('folderId');

    const fetchFolders = async () => {
        try {
            const data = await listFolders();
            setFolders(data);
        } catch (err) {
            console.error('Failed to fetch folders:', err);
        }
    };

    const fetchSharedFolders = async () => {
        try {
            const data = await listSharedFolders();
            setSharedFolders(data);
        } catch (err) {
            console.error('Failed to fetch shared folders:', err);
        }
    };

    useEffect(() => {
        fetchFolders();
        fetchSharedFolders();
    }, []);

    useEffect(() => {
        const handleUpdate = () => {
            fetchFolders();
            fetchSharedFolders();
        };
        window.addEventListener('folders-updated', handleUpdate);
        return () => window.removeEventListener('folders-updated', handleUpdate);
    }, []);

    useEffect(() => {
        function handleClickOutside(e) {
            if (createRef.current && !createRef.current.contains(e.target)) {
                setCreateOpen(false);
            }
            if (menuRef.current && !menuRef.current.contains(e.target)) {
                setActiveMenuFolderId(null);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleNavigate = (viewVal, folderIdVal) => {
        const queryParams = new URLSearchParams();
        if (viewVal) queryParams.set('view', viewVal);
        if (folderIdVal) queryParams.set('folderId', folderIdVal);
        
        if (location.pathname !== '/dashboard') {
            navigate(`/dashboard?${queryParams.toString()}`);
        } else {
            setSearchParams(queryParams);
        }
    };

    const [showCreateModal, setShowCreateModal] = useState(false);
    const [newFolderName, setNewFolderName] = useState('');

    const handleCreateFolder = (e) => {
        e?.stopPropagation();
        setNewFolderName(t('sidebar.newFolder'));
        setShowCreateModal(true);
    };

    const submitCreateFolder = async () => {
        const name = newFolderName.trim();
        if (!name) return;
        try {
            const newFolder = await createFolder(name);
            window.dispatchEvent(new Event('folders-updated'));
            setShowCreateModal(false);
            setNewFolderName('');
            handleNavigate(null, newFolder.id);
        } catch (err) {
            alert(err.message || t('sidebar.createFolderFailed'));
        }
    };

    const handleRenameClick = (folder) => {
        setSelectedFolderForAction(folder);
        setRenameFolderName(folder.name);
        setShowRenameModal(true);
        setActiveMenuFolderId(null);
    };

    const submitRenameFolder = async () => {
        if (!selectedFolderForAction) return;
        const name = renameFolderName.trim();
        if (!name || name === selectedFolderForAction.name) {
            setShowRenameModal(false);
            return;
        }
        try {
            await renameFolder(selectedFolderForAction.id, name);
            window.dispatchEvent(new Event('folders-updated'));
            setShowRenameModal(false);
            setSelectedFolderForAction(null);
        } catch (err) {
            alert(err.message || t('sidebar.renameFolderFailed'));
        }
    };

    const handleDeleteClick = (folder) => {
        setSelectedFolderForAction(folder);
        setShowDeleteConfirm(true);
        setActiveMenuFolderId(null);
    };

    const submitDeleteFolder = async () => {
        if (!selectedFolderForAction) return;
        try {
            await deleteFolder(selectedFolderForAction.id);
            window.dispatchEvent(new Event('folders-updated'));
            
            // If the deleted folder was active, redirect to my-files
            if (activeFolderId === selectedFolderForAction.id) {
                handleNavigate('my-files', null);
            }
            setSelectedFolderForAction(null);
        } catch (err) {
            alert(err.message || t('sidebar.deleteFolderFailed'));
        } finally {
            setShowDeleteConfirm(false);
        }
    };

    const isMyFilesActive = !activeFolderId && (activeView === 'my-files' || !activeView);
    const isSharedActive = activeView === 'shared';

    const width = collapsed ? '64px' : '232px';

    return (
        <aside style={{
            position: 'fixed',
            top: '80px',
            left: '16px',
            bottom: '16px',
            width,
            background: dashboard.sidebarBg,
            borderRadius: '12px',
            display: 'flex',
            flexDirection: 'column',
            padding: '16px 10px',
            boxShadow: '0 4px 16px rgba(45, 74, 62, 0.07)',
            transition: 'width 0.22s ease',
            overflow: 'hidden',
            zIndex: 90,
        }}>
            {/* Toggle collapse */}
            <button
                id="sidebar-collapse-btn"
                onClick={() => setCollapsed(v => !v)}
                title={collapsed ? t('sidebar.expandSidebar') : t('sidebar.collapseSidebar')}
                style={{
                    position: 'absolute',
                    top: '12px',
                    right: '10px',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '4px',
                    borderRadius: '6px',
                    color: brand.primary,
                    opacity: 0.5,
                    transition: 'opacity 0.15s',
                }}
                onMouseEnter={e => e.currentTarget.style.opacity = '1'}
                onMouseLeave={e => e.currentTarget.style.opacity = '0.5'}
            >
                {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
            </button>

            {/* Create New */}
            <div ref={createRef} style={{ position: 'relative', marginBottom: '20px', marginTop: '4px' }}>
                <button
                    id="sidebar-create-btn"
                    onClick={() => setCreateOpen(v => !v)}
                    style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        background: `linear-gradient(135deg, ${dashboard.createBtnGradientStart}, ${dashboard.createBtnGradientEnd})`,
                        color: dashboard.createBtnText,
                        border: 'none',
                        cursor: 'pointer',
                        borderRadius: '8px',
                        padding: collapsed ? '10px' : '10px 14px',
                        fontFamily: 'Manrope, sans-serif',
                        fontWeight: 600,
                        fontSize: '13px',
                        letterSpacing: '-0.01em',
                        transition: 'all 0.15s',
                        justifyContent: collapsed ? 'center' : 'flex-start',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                    }}
                >
                    <Plus size={16} strokeWidth={2.5} />
                    {!collapsed && <span style={{ flex: 1 }}>{t('sidebar.createNew')}</span>}
                    {!collapsed && <ChevronDown size={13} style={{ opacity: 0.7, transform: createOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.18s' }} />}
                </button>

                {createOpen && (
                    <div style={{
                        position: 'absolute',
                        top: 'calc(100% + 6px)',
                        left: 0,
                        right: 0,
                        background: '#FFFFFF',
                        borderRadius: '10px',
                        boxShadow: dashboard.menuShadow,
                        overflow: 'hidden',
                        zIndex: 300,
                        padding: '6px',
                    }}>
                        {CREATE_MENU.map(item => (
                            <button
                                key={item.id}
                                id={`create-menu-${item.id}`}
                                onClick={async () => {
                                    if (item.comingSoon) return;
                                    setCreateOpen(false);
                                    
                                    if (item.id === 'graph') {
                                        try {
                                            const project = await createGraphProject({ folderId: activeFolderId });
                                            navigate(`/analysis?projectId=${project.id}`);
                                        } catch (err) {
                                            console.error("Failed to create graph project:", err);
                                            alert(t('sidebar.createGraphFailed'));
                                        }
                                    } else if (item.path) {
                                        // Pass current folderId query param to SketchPage if active
                                        const folderQuery = activeFolderId ? `&folderId=${activeFolderId}` : '';
                                        navigate(`${item.path}?folderId=${activeFolderId || ''}`);
                                    }
                                }}
                                style={{
                                    ...createMenuItemStyle,
                                    opacity: item.comingSoon ? 0.55 : 1,
                                    cursor: item.comingSoon ? 'default' : 'pointer',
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
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {/* Main navigation */}
            <nav style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                gap: '2px',
                overflowY: 'auto',
                marginRight: '-4px',
                paddingRight: '4px',
            }}>
                {/* 1. CREATED BY ME */}
                {collapsed ? (
                    <button
                        id="sidebar-nav-my-files-collapsed"
                        onClick={() => handleNavigate('my-files', null)}
                        title={t('sidebar.myFiles')}
                        style={getItemStyle(isMyFilesActive, collapsed)}
                        onMouseEnter={e => { if (!isMyFilesActive) e.currentTarget.style.background = dashboard.sidebarActiveBg; }}
                        onMouseLeave={e => { if (!isMyFilesActive) e.currentTarget.style.background = 'none'; }}
                    >
                        {isMyFilesActive ? (
                            <FolderOpen size={15} color={dashboard.sidebarActiveText} strokeWidth={2.5} style={{ flexShrink: 0 }} />
                        ) : (
                            <Folder size={15} color={dashboard.sidebarInactiveText} strokeWidth={1.75} style={{ flexShrink: 0 }} />
                        )}
                    </button>
                ) : (
                    <>
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '8px 10px',
                                marginTop: '12px',
                                marginBottom: '4px',
                                cursor: 'pointer',
                                userSelect: 'none',
                            }}
                            onClick={() => setCreatedCategoryOpen(v => !v)}
                        >
                            <span style={{
                                fontFamily: 'Inter, sans-serif',
                                fontSize: '11px',
                                fontWeight: 700,
                                color: '#8A9A90',
                                letterSpacing: '0.05em',
                                textTransform: 'uppercase',
                            }}>
                                {t('sidebar.createdByMe')}
                            </span>
                            <ChevronDown size={12} color="#8A9A90" style={{
                                transform: createdCategoryOpen ? 'rotate(0deg)' : 'rotate(-90deg)',
                                transition: 'transform 0.18s ease',
                            }} />
                        </div>

                        {createdCategoryOpen && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                {/* My Files link */}
                                <button
                                    id="sidebar-nav-my-files"
                                    onClick={() => handleNavigate('my-files', null)}
                                    title={t('sidebar.myFiles')}
                                    style={getItemStyle(isMyFilesActive, collapsed)}
                                    onMouseEnter={e => { if (!isMyFilesActive) e.currentTarget.style.background = dashboard.sidebarActiveBg; }}
                                    onMouseLeave={e => { if (!isMyFilesActive) e.currentTarget.style.background = 'none'; }}
                                >
                                    {isMyFilesActive ? (
                                        <FolderOpen size={15} color={dashboard.sidebarActiveText} strokeWidth={2.5} style={{ flexShrink: 0 }} />
                                    ) : (
                                        <Folder size={15} color={dashboard.sidebarInactiveText} strokeWidth={1.75} style={{ flexShrink: 0 }} />
                                    )}
                                    <span>{t('sidebar.myFiles')}</span>
                                </button>

                                {/* Folder List */}
                                {folders.map(folder => {
                                    const isFolderActive = activeFolderId === folder.id;
                                    return (
                                        <div
                                            key={folder.id}
                                            style={{
                                                position: 'relative',
                                                display: 'flex',
                                                alignItems: 'center',
                                                width: '100%',
                                            }}
                                            onMouseEnter={() => setHoveredFolderId(folder.id)}
                                            onMouseLeave={() => setHoveredFolderId(null)}
                                        >
                                            <button
                                                id={`sidebar-folder-${folder.id}`}
                                                onClick={() => handleNavigate(null, folder.id)}
                                                title={folder.name}
                                                style={{
                                                    ...getItemStyle(isFolderActive, collapsed),
                                                    paddingRight: !collapsed ? '32px' : '10px',
                                                }}
                                                onMouseEnter={e => { if (!isFolderActive) e.currentTarget.style.background = dashboard.sidebarActiveBg; }}
                                                onMouseLeave={e => { if (!isFolderActive) e.currentTarget.style.background = 'none'; }}
                                            >
                                                {isFolderActive ? (
                                                    <FolderOpen size={14} color={dashboard.sidebarActiveText} strokeWidth={2.2} style={{ flexShrink: 0 }} />
                                                ) : (
                                                    <Folder size={14} color={dashboard.sidebarInactiveText} strokeWidth={1.7} style={{ flexShrink: 0 }} />
                                                )}
                                                <span style={{
                                                    textOverflow: 'ellipsis',
                                                    overflow: 'hidden',
                                                    whiteSpace: 'nowrap',
                                                    flex: 1,
                                                }}>
                                                    {folder.name}
                                                </span>
                                            </button>

                                            {/* 3-dot menu button */}
                                            {!collapsed && (hoveredFolderId === folder.id || activeMenuFolderId === folder.id) && (
                                                <div style={{ position: 'absolute', right: '6px', display: 'flex', alignItems: 'center', zIndex: 100 }}>
                                                    <button
                                                        id={`folder-menu-btn-${folder.id}`}
                                                        onClick={e => {
                                                            e.stopPropagation();
                                                            setActiveMenuFolderId(activeMenuFolderId === folder.id ? null : folder.id);
                                                        }}
                                                        style={{
                                                            background: 'none',
                                                            border: 'none',
                                                            cursor: 'pointer',
                                                            padding: '4px',
                                                            borderRadius: '4px',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            color: isFolderActive ? dashboard.sidebarActiveText : dashboard.sidebarInactiveText,
                                                        }}
                                                    >
                                                        <MoreVertical size={13} />
                                                    </button>

                                                    {/* Folder action dropdown menu */}
                                                    {activeMenuFolderId === folder.id && (
                                                        <div
                                                            ref={menuRef}
                                                            style={{
                                                                position: 'absolute',
                                                                top: '24px',
                                                                right: 0,
                                                                background: '#FFFFFF',
                                                                borderRadius: '8px',
                                                                boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                                                                border: '1px solid #E2E8F0',
                                                                minWidth: '120px',
                                                                zIndex: 1000,
                                                                padding: '4px',
                                                            }}
                                                        >
                                                            <button
                                                                onClick={e => {
                                                                    e.stopPropagation();
                                                                    setActiveMenuFolderId(null);
                                                                    setShareFolderTarget(folder);
                                                                }}
                                                                style={dropdownItemStyle}
                                                            >
                                                                <Share2 size={12} style={{ marginRight: '6px' }} />
                                                                {t('common.share')}
                                                            </button>
                                                            <button
                                                                onClick={e => {
                                                                    e.stopPropagation();
                                                                    handleRenameClick(folder);
                                                                }}
                                                                style={dropdownItemStyle}
                                                            >
                                                                <Edit2 size={12} style={{ marginRight: '6px' }} />
                                                                {t('common.rename')}
                                                            </button>
                                                            <button
                                                                onClick={e => {
                                                                    e.stopPropagation();
                                                                    handleDeleteClick(folder);
                                                                }}
                                                                style={{ ...dropdownItemStyle, color: '#BA1A1A' }}
                                                            >
                                                                <Trash2 size={12} style={{ marginRight: '6px' }} />
                                                                {t('common.delete')}
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}

                                {/* + New Folder CTA */}
                                <button
                                    id="sidebar-create-folder-btn"
                                    onClick={handleCreateFolder}
                                    title={t('sidebar.newFolder')}
                                    style={{
                                        ...getItemStyle(false, collapsed),
                                        color: '#2F8F6A', // branding accent green
                                        fontWeight: 500,
                                        opacity: 0.9,
                                    }}
                                    onMouseEnter={e => e.currentTarget.style.background = dashboard.sidebarActiveBg}
                                    onMouseLeave={e => e.currentTarget.style.background = 'none'}
                                >
                                    <Plus size={14} color="#2F8F6A" strokeWidth={2.5} style={{ flexShrink: 0 }} />
                                    <span>{t('sidebar.newFolder')}</span>
                                </button>
                            </div>
                        )}
                    </>
                )}

                {/* Collapsed Individual Folders view */}
                {collapsed && folders.map(folder => {
                    const isFolderActive = activeFolderId === folder.id;
                    return (
                        <button
                            key={folder.id}
                            id={`sidebar-folder-${folder.id}-collapsed`}
                            onClick={() => handleNavigate(null, folder.id)}
                            title={folder.name}
                            style={getItemStyle(isFolderActive, collapsed)}
                            onMouseEnter={e => { if (!isFolderActive) e.currentTarget.style.background = dashboard.sidebarActiveBg; }}
                            onMouseLeave={e => { if (!isFolderActive) e.currentTarget.style.background = 'none'; }}
                        >
                            {isFolderActive ? (
                                <FolderOpen size={15} color={dashboard.sidebarActiveText} strokeWidth={2.5} style={{ flexShrink: 0 }} />
                            ) : (
                                <Folder size={15} color={dashboard.sidebarInactiveText} strokeWidth={1.75} style={{ flexShrink: 0 }} />
                            )}
                        </button>
                    );
                })}

                {/* Collapsed + New folder button */}
                {collapsed && (
                    <button
                        id="sidebar-create-folder-btn-collapsed"
                        onClick={handleCreateFolder}
                        title={t('sidebar.newFolder')}
                        style={getItemStyle(false, collapsed)}
                        onMouseEnter={e => e.currentTarget.style.background = dashboard.sidebarActiveBg}
                        onMouseLeave={e => e.currentTarget.style.background = 'none'}
                    >
                        <Plus size={15} color="#2F8F6A" strokeWidth={2.5} style={{ flexShrink: 0 }} />
                    </button>
                )}

                {/* 2. SHARED WITH ME */}
                {collapsed ? (
                    <button
                        id="sidebar-nav-shared-collapsed"
                        onClick={() => handleNavigate('shared', null)}
                        title={t('sidebar.sharedFiles')}
                        style={getItemStyle(isSharedActive, collapsed)}
                        onMouseEnter={e => { if (!isSharedActive) e.currentTarget.style.background = dashboard.sidebarActiveBg; }}
                        onMouseLeave={e => { if (!isSharedActive) e.currentTarget.style.background = 'none'; }}
                    >
                        <Users size={15} color={isSharedActive ? dashboard.sidebarActiveText : dashboard.sidebarInactiveText} strokeWidth={isSharedActive ? 2.5 : 1.75} style={{ flexShrink: 0 }} />
                    </button>
                ) : (
                    <>
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '8px 10px',
                                marginTop: '16px',
                                marginBottom: '4px',
                                cursor: 'pointer',
                                userSelect: 'none',
                            }}
                            onClick={() => setSharedCategoryOpen(v => !v)}
                        >
                            <span style={{
                                fontFamily: 'Inter, sans-serif',
                                fontSize: '11px',
                                fontWeight: 700,
                                color: '#8A9A90',
                                letterSpacing: '0.05em',
                                textTransform: 'uppercase',
                            }}>
                                {t('sidebar.sharedWithMe')}
                            </span>
                            <ChevronDown size={12} color="#8A9A90" style={{
                                transform: sharedCategoryOpen ? 'rotate(0deg)' : 'rotate(-90deg)',
                                transition: 'transform 0.18s ease',
                            }} />
                        </div>

                        {sharedCategoryOpen && (
                            <>
                                <button
                                    id="sidebar-nav-shared"
                                    onClick={() => handleNavigate('shared', null)}
                                    title={t('sidebar.sharedFiles')}
                                    style={getItemStyle(isSharedActive, collapsed)}
                                    onMouseEnter={e => { if (!isSharedActive) e.currentTarget.style.background = dashboard.sidebarActiveBg; }}
                                    onMouseLeave={e => { if (!isSharedActive) e.currentTarget.style.background = 'none'; }}
                                >
                                    <Users size={15} color={isSharedActive ? dashboard.sidebarActiveText : dashboard.sidebarInactiveText} strokeWidth={isSharedActive ? 2.5 : 1.75} style={{ flexShrink: 0 }} />
                                    <span>{t('sidebar.sharedFiles')}</span>
                                </button>

                                {/* Individually shared folders -- same row anatomy as an owned
                                    folder under "Created by me", plus who shared it. No 3-dot
                                    menu here: rename/delete/re-share stay the owner's alone. */}
                                {sharedFolders.map(folder => {
                                    const isFolderActive = activeFolderId === folder.id;
                                    return (
                                        <button
                                            key={folder.id}
                                            id={`sidebar-shared-folder-${folder.id}`}
                                            onClick={() => handleNavigate(null, folder.id)}
                                            title={t('sidebar.sharedByTitle', { folder: folder.name, name: folder.sharedBy?.name ?? t('sidebar.aTeammate') })}
                                            style={{
                                                ...getItemStyle(isFolderActive, collapsed),
                                                alignItems: 'flex-start',
                                                paddingLeft: '26px',
                                            }}
                                            onMouseEnter={e => { if (!isFolderActive) e.currentTarget.style.background = dashboard.sidebarActiveBg; }}
                                            onMouseLeave={e => { if (!isFolderActive) e.currentTarget.style.background = 'none'; }}
                                        >
                                            {isFolderActive ? (
                                                <FolderOpen size={14} color={dashboard.sidebarActiveText} strokeWidth={2.2} style={{ flexShrink: 0, marginTop: '1px' }} />
                                            ) : (
                                                <Folder size={14} color={dashboard.sidebarInactiveText} strokeWidth={1.7} style={{ flexShrink: 0, marginTop: '1px' }} />
                                            )}
                                            <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                                                <span style={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                                                    {folder.name}
                                                </span>
                                                <span style={{
                                                    fontSize: '10.5px', fontWeight: 400, color: '#8A9A90',
                                                    textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap',
                                                }}>
                                                    {t('sidebar.sharedBy', { name: folder.sharedBy?.name ?? t('sidebar.aTeammate') })}
                                                </span>
                                            </span>
                                        </button>
                                    );
                                })}
                            </>
                        )}
                    </>
                )}
            </nav>

            {/* Collapsed shared-folder icons -- mirrors the collapsed owned-folder icons below "My files". */}
            {collapsed && sharedFolders.map(folder => {
                const isFolderActive = activeFolderId === folder.id;
                return (
                    <button
                        key={folder.id}
                        id={`sidebar-shared-folder-${folder.id}-collapsed`}
                        onClick={() => handleNavigate(null, folder.id)}
                        title={`${folder.name} — from ${folder.sharedBy?.name ?? 'a teammate'}`}
                        style={getItemStyle(isFolderActive, collapsed)}
                        onMouseEnter={e => { if (!isFolderActive) e.currentTarget.style.background = dashboard.sidebarActiveBg; }}
                        onMouseLeave={e => { if (!isFolderActive) e.currentTarget.style.background = 'none'; }}
                    >
                        {isFolderActive ? (
                            <FolderOpen size={15} color={dashboard.sidebarActiveText} strokeWidth={2.5} style={{ flexShrink: 0 }} />
                        ) : (
                            <Folder size={15} color={dashboard.sidebarInactiveText} strokeWidth={1.75} style={{ flexShrink: 0 }} />
                        )}
                    </button>
                );
            })}

            {/* Footer */}
            <div style={{ borderTop: `1px solid rgba(209, 213, 208, 0.5)`, paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                {footerItems.map(item => {
                    const isItemActive = !!item.path && location.pathname === item.path;
                    return (
                        <button
                            key={item.id}
                            id={`sidebar-footer-${item.id}`}
                            title={t(item.labelKey)}
                            onClick={item.path ? () => navigate(item.path) : undefined}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '10px',
                                width: '100%',
                                background: isItemActive ? dashboard.sidebarActiveBg : 'none',
                                border: 'none',
                                cursor: 'pointer',
                                borderRadius: '8px',
                                padding: '9px 10px',
                                fontFamily: 'Inter, sans-serif',
                                fontSize: '13px',
                                fontWeight: isItemActive ? 600 : 400,
                                color: isItemActive ? dashboard.sidebarActiveText : dashboard.sidebarInactiveText,
                                justifyContent: collapsed ? 'center' : 'flex-start',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                transition: 'background 0.12s',
                            }}
                            onMouseEnter={e => { if (!isItemActive) e.currentTarget.style.background = dashboard.sidebarActiveBg; }}
                            onMouseLeave={e => { if (!isItemActive) e.currentTarget.style.background = 'none'; }}
                        >
                            <item.icon size={15} color={isItemActive ? dashboard.sidebarActiveText : dashboard.sidebarInactiveText} strokeWidth={isItemActive ? 2.5 : 1.75} style={{ flexShrink: 0 }} />
                            {!collapsed && t(item.labelKey)}
                        </button>
                    );
                })}
            </div>

            {/* Folder Creation Modal */}
            {showCreateModal && createPortal(
                <div style={{
                    position: 'fixed',
                    inset: 0,
                    background: 'rgba(7, 20, 14, 0.55)',
                    backdropFilter: 'blur(4px)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 10000,
                }} onClick={() => setShowCreateModal(false)}>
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
                            }}>{t('sidebar.newFolderModal.title')}</h3>
                            <p style={{
                                margin: '4px 0 0',
                                fontFamily: 'Inter, sans-serif',
                                fontSize: '12px',
                                color: '#64748B',
                            }}>
                                {t('sidebar.newFolderModal.prompt')}
                            </p>
                        </div>

                        <input
                            type="text"
                            autoFocus
                            value={newFolderName}
                            onChange={e => setNewFolderName(e.target.value)}
                            onFocus={e => e.target.select()}
                            onKeyDown={e => {
                                if (e.key === 'Enter') submitCreateFolder();
                                if (e.key === 'Escape') setShowCreateModal(false);
                            }}
                            style={{
                                width: '100%',
                                padding: '10px 12px',
                                fontSize: '13px',
                                fontFamily: 'Inter, sans-serif',
                                color: '#1E293B',
                                border: '1px solid #D1D5D0',
                                borderRadius: '10px',
                                outline: 'none',
                                background: '#FFFFFF',
                                transition: 'border-color 0.15s, box-shadow 0.15s',
                                boxSizing: 'border-box',
                            }}
                        />

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                            <button
                                onClick={() => setShowCreateModal(false)}
                                style={{
                                    padding: '8px 16px',
                                    border: '1px solid #D1D5D0',
                                    borderRadius: '8px',
                                    background: '#FFFFFF',
                                    cursor: 'pointer',
                                    fontSize: '13px',
                                    fontFamily: 'Inter, sans-serif',
                                    color: brand.primary,
                                    fontWeight: 500,
                                }}
                            >
                                {t('common.cancel')}
                            </button>
                            <button
                                onClick={submitCreateFolder}
                                disabled={!newFolderName.trim()}
                                style={{
                                    padding: '8px 16px',
                                    border: 'none',
                                    borderRadius: '8px',
                                    background: brand.primary,
                                    color: '#FFFFFF',
                                    cursor: newFolderName.trim() ? 'pointer' : 'not-allowed',
                                    fontSize: '13px',
                                    fontFamily: 'Inter, sans-serif',
                                    fontWeight: 600,
                                    opacity: newFolderName.trim() ? 1 : 0.6,
                                }}
                            >
                                {t('common.create')}
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* Rename folder Modal */}
            {showRenameModal && createPortal(
                <div style={{
                    position: 'fixed',
                    inset: 0,
                    background: 'rgba(7, 20, 14, 0.55)',
                    backdropFilter: 'blur(4px)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 10000,
                }} onClick={() => setShowRenameModal(false)}>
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
                            }}>{t('sidebar.renameFolderModal.title')}</h3>
                            <p style={{
                                margin: '4px 0 0',
                                fontFamily: 'Inter, sans-serif',
                                fontSize: '12px',
                                color: '#64748B',
                            }}>
                                {t('sidebar.renameFolderModal.prompt')}
                            </p>
                        </div>

                        <input
                            type="text"
                            autoFocus
                            value={renameFolderName}
                            onChange={e => setRenameFolderName(e.target.value)}
                            onFocus={e => e.target.select()}
                            onKeyDown={e => {
                                if (e.key === 'Enter') submitRenameFolder();
                                if (e.key === 'Escape') setShowRenameModal(false);
                            }}
                            style={{
                                width: '100%',
                                padding: '10px 12px',
                                fontSize: '13px',
                                fontFamily: 'Inter, sans-serif',
                                color: '#1E293B',
                                border: '1px solid #D1D5D0',
                                borderRadius: '10px',
                                outline: 'none',
                                background: '#FFFFFF',
                                transition: 'border-color 0.15s, box-shadow 0.15s',
                                boxSizing: 'border-box',
                            }}
                        />

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                            <button
                                onClick={() => setShowRenameModal(false)}
                                style={{
                                    padding: '8px 16px',
                                    border: '1px solid #D1D5D0',
                                    borderRadius: '8px',
                                    background: '#FFFFFF',
                                    cursor: 'pointer',
                                    fontSize: '13px',
                                    fontFamily: 'Inter, sans-serif',
                                    color: brand.primary,
                                    fontWeight: 500,
                                }}
                            >
                                {t('common.cancel')}
                            </button>
                            <button
                                onClick={submitRenameFolder}
                                disabled={!renameFolderName.trim()}
                                style={{
                                    padding: '8px 16px',
                                    border: 'none',
                                    borderRadius: '8px',
                                    background: brand.primary,
                                    color: '#FFFFFF',
                                    cursor: renameFolderName.trim() ? 'pointer' : 'not-allowed',
                                    fontSize: '13px',
                                    fontFamily: 'Inter, sans-serif',
                                    fontWeight: 600,
                                    opacity: renameFolderName.trim() ? 1 : 0.6,
                                }}
                            >
                                {t('common.save')}
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* Confirm Folder Deletion Dialog */}
            <ConfirmDialog
                visible={showDeleteConfirm}
                title={t('sidebar.deleteFolderModal.title')}
                message={t('sidebar.deleteFolderModal.message', { name: selectedFolderForAction?.name })}
                variant="warning"
                actions={[
                    {
                        label: t('common.cancel'),
                        onClick: () => setShowDeleteConfirm(false),
                        variant: 'secondary',
                    },
                    {
                        label: t('common.delete'),
                        onClick: submitDeleteFolder,
                        variant: 'danger',
                    },
                ]}
                onBackdropClick={() => setShowDeleteConfirm(false)}
            />

            {shareFolderTarget && createPortal(
                <ShareModal
                    resourceType="FOLDER"
                    resourceId={shareFolderTarget.id}
                    resourceName={shareFolderTarget.name}
                    onClose={() => setShareFolderTarget(null)}
                />,
                document.body
            )}
        </aside>
    );
}

const createMenuItemStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    width: '100%',
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    borderRadius: '8px',
    padding: '8px 10px',
    textAlign: 'left',
    transition: 'background 0.12s',
};

const getItemStyle = (isActive, collapsed) => ({
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    width: '100%',
    background: isActive ? dashboard.sidebarActiveBg : 'none',
    border: 'none',
    cursor: 'pointer',
    borderRadius: '8px',
    padding: '9px 10px',
    fontFamily: 'Inter, sans-serif',
    fontSize: '13px',
    fontWeight: isActive ? 600 : 400,
    color: isActive ? dashboard.sidebarActiveText : dashboard.sidebarInactiveText,
    textAlign: 'left',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    transition: 'background 0.12s, color 0.12s',
    justifyContent: collapsed ? 'center' : 'flex-start',
    boxSizing: 'border-box',
});

const dropdownItemStyle = {
    display: 'flex',
    alignItems: 'center',
    width: '100%',
    background: 'none',
    border: 'none',
    padding: '6px 8px',
    fontSize: '12px',
    fontFamily: 'Inter, sans-serif',
    cursor: 'pointer',
    borderRadius: '4px',
    textAlign: 'left',
    color: '#334155',
    transition: 'background 0.1s',
};
