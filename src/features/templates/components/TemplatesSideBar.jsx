import { brand, dashboard } from '@/theme/colors';
import { PenTool, Image, Users, HelpCircle, Database } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function TemplatesSideBar({
    activeTab,
    setActiveTab
}) {
    const navigate = useNavigate();
    const discoverItems = [
        { id: 'illustrations', label: 'Illustrations', icon: PenTool },
        { id: 'posters',       label: 'Posters',       icon: Image },
        { id: 'creators',      label: 'Creators',      icon: Users },
    ];

    return (
        <aside style={{
            position: 'fixed',
            top: '80px',
            left: '16px',
            bottom: '16px',
            width: '232px',
            background: dashboard.sidebarBg,
            borderRadius: '12px',
            display: 'flex',
            flexDirection: 'column',
            padding: '16px 12px',
            boxShadow: '0 4px 16px rgba(45, 74, 62, 0.07)',
            boxSizing: 'border-box',
            overflow: 'hidden', // Fixed height, scrolls internally
            zIndex: 90,
        }}>
            {/* Header: Discover Section */}
            <div style={{ marginBottom: '20px', flexShrink: 0 }}>
                <h4 style={{
                    margin: '0 0 10px 4px',
                    fontFamily: 'Manrope, sans-serif',
                    fontSize: '11px',
                    fontWeight: 700,
                    color: dashboard.sidebarInactiveText,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em'
                }}>
                    Discover
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {discoverItems.map(item => {
                        const Icon = item.icon;
                        const isActive = activeTab === item.id;
                        return (
                            <button
                                key={item.id}
                                onClick={() => setActiveTab(item.id)}
                                style={{
                                    width: '100%',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '10px',
                                    background: isActive ? dashboard.sidebarActiveBg : 'none',
                                    border: 'none',
                                    cursor: 'pointer',
                                    borderRadius: '8px',
                                    padding: '9px 12px',
                                    fontFamily: 'Inter, sans-serif',
                                    fontWeight: isActive ? 600 : 500,
                                    fontSize: '13px',
                                    color: isActive ? brand.primary : dashboard.sidebarInactiveText,
                                    textAlign: 'left',
                                    transition: 'all 0.15s',
                                }}
                                onMouseEnter={e => {
                                    if (!isActive) e.currentTarget.style.background = 'rgba(226, 232, 224, 0.5)';
                                }}
                                onMouseLeave={e => {
                                    if (!isActive) e.currentTarget.style.background = 'none';
                                }}
                            >
                                <Icon size={16} style={{ color: isActive ? brand.accent : dashboard.sidebarInactiveText }} />
                                <span>{item.label}</span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Empty Middle section (Browse and Categories/Layout have been removed/moved next to search bar) */}
            <div style={{ flex: 1 }} />

            {/* Sidebar Footer Details (Same as main app dashboard) - Pinned at bottom */}
            <div style={{
                marginTop: 'auto',
                borderTop: '1px solid #E2E8F0',
                paddingTop: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                flexShrink: 0
            }}>
                <button style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    borderRadius: '8px',
                    padding: '8px 12px',
                    fontFamily: 'Inter, sans-serif',
                    fontWeight: 500,
                    fontSize: '13px',
                    color: dashboard.sidebarInactiveText,
                    textAlign: 'left'
                }}>
                    <HelpCircle size={16} />
                    <span>Help Center</span>
                </button>
                <button onClick={() => navigate('/dashboard/storage')} style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    borderRadius: '8px',
                    padding: '8px 12px',
                    fontFamily: 'Inter, sans-serif',
                    fontWeight: 500,
                    fontSize: '13px',
                    color: dashboard.sidebarInactiveText,
                    textAlign: 'left'
                }}>
                    <Database size={16} />
                    <span>Storage</span>
                </button>
            </div>
        </aside>
    );
}
