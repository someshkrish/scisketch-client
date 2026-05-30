import { useState, useRef, useEffect } from 'react';
import {
    FolderOpen, Users, Clock, Archive, HelpCircle, Database,
    Plus, PenTool, Image, BarChart2, Folder, ChevronRight, ChevronLeft, ChevronDown,
} from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';
import { useNavigate, useLocation } from 'react-router-dom';

const NAV_ITEMS = [
    { id: 'my-files',     icon: FolderOpen, label: 'My files',      path: '/dashboard' },
    { id: 'shared',       icon: Users,      label: 'Shared with me', path: '/dashboard/shared' },
    { id: 'recent',       icon: Clock,      label: 'Recent',         path: '/dashboard/recent' },
    { id: 'archived',     icon: Archive,    label: 'Archived',       path: '/dashboard/archived' },
];

const FOOTER_ITEMS = [
    { id: 'help',    icon: HelpCircle, label: 'Help Center' },
    { id: 'storage', icon: Database,   label: 'Storage' },
];

const CREATE_MENU = [
    { id: 'illustration', icon: PenTool,   label: 'Illustration',  path: '/illustration' },
    { id: 'poster',       icon: Image,     label: 'Poster Builder', path: '/poster' },
    { id: 'graph',        icon: BarChart2, label: 'Graph',          path: '/graph' },
];

export default function SideNavBar() {
    const navigate = useNavigate();
    const location = useLocation();
    const [createOpen, setCreateOpen] = useState(false);
    const [collapsed, setCollapsed] = useState(false);
    const createRef = useRef(null);

    useEffect(() => {
        function handleClickOutside(e) {
            if (createRef.current && !createRef.current.contains(e.target)) {
                setCreateOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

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
                title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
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
                    {!collapsed && <span style={{ flex: 1 }}>Create New</span>}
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
                                    } else if (item.path) {
                                        navigate(item.path);
                                    }
                                }}
                                style={{
                                    ...createMenuItemStyle,
                                    opacity: item.comingSoon ? 0.55 : 1,
                                    cursor: item.comingSoon ? 'default' : 'pointer',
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

            {/* Main navigation */}
            <nav style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '2px' }}>
                {NAV_ITEMS.map(item => {
                    const isActive = location.pathname === item.path;
                    return (
                        <button
                            key={item.id}
                            id={`sidebar-nav-${item.id}`}
                            onClick={() => navigate(item.path)}
                            title={item.label}
                            style={{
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
                            }}
                            onMouseEnter={e => { if (!isActive) e.currentTarget.style.background = dashboard.sidebarActiveBg; }}
                            onMouseLeave={e => { if (!isActive) e.currentTarget.style.background = 'none'; }}
                        >
                            <item.icon
                                size={15}
                                color={isActive ? dashboard.sidebarActiveText : dashboard.sidebarInactiveText}
                                strokeWidth={isActive ? 2.5 : 1.75}
                                style={{ flexShrink: 0 }}
                            />
                            {!collapsed && item.label}
                        </button>
                    );
                })}
            </nav>

            {/* Footer */}
            <div style={{ borderTop: `1px solid rgba(209, 213, 208, 0.5)`, paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                {FOOTER_ITEMS.map(item => (
                    <button
                        key={item.id}
                        id={`sidebar-footer-${item.id}`}
                        title={item.label}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                            width: '100%',
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            borderRadius: '8px',
                            padding: '9px 10px',
                            fontFamily: 'Inter, sans-serif',
                            fontSize: '13px',
                            color: dashboard.sidebarInactiveText,
                            justifyContent: collapsed ? 'center' : 'flex-start',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            transition: 'background 0.12s',
                        }}
                        onMouseEnter={e => e.currentTarget.style.background = dashboard.sidebarActiveBg}
                        onMouseLeave={e => e.currentTarget.style.background = 'none'}
                    >
                        <item.icon size={15} color={dashboard.sidebarInactiveText} strokeWidth={1.75} style={{ flexShrink: 0 }} />
                        {!collapsed && item.label}
                    </button>
                ))}
            </div>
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
