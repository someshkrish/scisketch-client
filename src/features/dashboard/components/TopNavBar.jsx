import { useState, useRef, useEffect } from 'react';
import { Search, ChevronDown, LogOut, User, Building2 } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';
import { useAuth } from '@/features/auth';
import { WorkspacePickerPopup } from '@/features/organization';
import { useCommandPalette } from '@/features/commandPalette';
import { useI18n, LanguageSwitcher } from '@/features/i18n';
import { useNavigate, useLocation } from 'react-router-dom';
import NotificationBell from './NotificationBell';

export default function TopNavBar() {
    const { profile, logout } = useAuth();
    const { openPalette } = useCommandPalette();
    const { t } = useI18n();
    const navigate = useNavigate();
    const location = useLocation();
    const [profileOpen, setProfileOpen] = useState(false);
    const [workspacePickerOpen, setWorkspacePickerOpen] = useState(false);
    const profileRef = useRef(null);

    const navLinks = [
        { labelKey: 'nav.gallery',            activeOn: ['/dashboard'] },
        { labelKey: 'nav.communityTemplates', activeOn: ['/dashboard/templates'] },
        { labelKey: 'nav.learningHub',        activeOn: ['/dashboard/learn'] },
    ];

    // Identify activeIndex using longest prefix matching first (resolves /dashboard vs /dashboard/templates match conflicts)
    const sortedLinksWithIndex = navLinks
        .map((link, index) => ({ link, index }))
        .sort((a, b) => b.link.activeOn[0].length - a.link.activeOn[0].length);

    const match = sortedLinksWithIndex.find(({ link }) =>
        link.activeOn.some(path => location.pathname === path || location.pathname.startsWith(path + '/'))
    );
    const activeIndex = match ? match.index : -1;

    const [underlineStyle, setUnderlineStyle] = useState({ left: 0, width: 0, opacity: 0 });
    const tabRefs = useRef([]);

    // Recalculate underline position on active tab change or screen resize
    useEffect(() => {
        const updateUnderline = () => {
            if (activeIndex !== -1 && tabRefs.current[activeIndex]) {
                const el = tabRefs.current[activeIndex];
                setUnderlineStyle({
                    left: el.offsetLeft,
                    width: el.offsetWidth,
                    opacity: 1,
                });
            } else {
                setUnderlineStyle(prev => ({ ...prev, opacity: 0 }));
            }
        };

        updateUnderline();
        window.addEventListener('resize', updateUnderline);
        return () => window.removeEventListener('resize', updateUnderline);
    }, [activeIndex]);

    useEffect(() => {
        function handleClickOutside(e) {
            if (profileRef.current && !profileRef.current.contains(e.target)) {
                setProfileOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleLogout = async () => {
        await logout();
        navigate('/login');
    };

    return (
        <>
        <header style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            height: '64px',
            background: dashboard.topBarBg,
            boxShadow: dashboard.topBarShadow,
            display: 'flex',
            alignItems: 'center',
            padding: '0 24px',
            gap: '0',
            zIndex: 100,
        }}>
            {/* Logo */}
            <div
                style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', flexShrink: 0 }}
                onClick={() => navigate('/dashboard')}
            >
                <img
                    src="/big logo 2.png"
                    alt="SciSketch"
                    style={{
                        height: '32px',
                        width: 'auto',
                        objectFit: 'contain',
                        mixBlendMode: 'multiply',
                        display: 'block',
                    }}
                />
            </div>

            {/* Nav links — immediately after logo */}
            <nav style={{ position: 'relative', display: 'flex', alignItems: 'stretch', height: '100%', marginLeft: '8px' }}>
                {navLinks.map(({ labelKey, activeOn }, index) => {
                    const isActive = index === activeIndex;
                    return (
                        <button
                            key={labelKey}
                            ref={el => tabRefs.current[index] = el}
                            onClick={() => navigate(activeOn[0])}
                            style={{
                                position: 'relative',
                                background: 'none',
                                border: 'none',
                                cursor: 'pointer',
                                padding: '0 14px',
                                fontFamily: 'Manrope, sans-serif',
                                fontWeight: isActive ? 600 : 500,
                                fontSize: '14px',
                                color: brand.primary,
                                opacity: isActive ? 1 : 0.65,
                                transition: 'opacity 0.15s',
                                borderBottom: '2px solid transparent',
                            }}
                            onMouseEnter={e => { if (!isActive) e.currentTarget.style.opacity = '1'; }}
                            onMouseLeave={e => { if (!isActive) e.currentTarget.style.opacity = '0.65'; }}
                        >
                            {t(labelKey)}
                        </button>
                    );
                })}
                {/* Smooth sliding underline */}
                <div style={{
                    position: 'absolute',
                    bottom: 0,
                    left: underlineStyle.left,
                    width: underlineStyle.width,
                    height: '2px',
                    background: brand.accent,
                    opacity: underlineStyle.opacity,
                    transition: 'left 0.22s cubic-bezier(0.4, 0, 0.2, 1), width 0.22s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.22s',
                }} />
            </nav>

            {/* Spacer — pushes right actions to the far right */}
            <div style={{ flex: 1 }} />


            {/* Right actions */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: '180px', justifyContent: 'flex-end' }}>
                {/* Search -- opens the command palette (⌘K also works from anywhere) rather
                    than being a real text field itself; the actual typing happens in the
                    palette's own input once it's open. */}
                <button
                    type="button"
                    onClick={openPalette}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        background: dashboard.searchBg,
                        border: 'none',
                        borderRadius: '20px',
                        padding: '7px 14px',
                        cursor: 'pointer',
                    }}
                >
                    <Search size={14} color={dashboard.searchText} />
                    <span style={{
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '13px',
                        color: dashboard.searchText,
                        width: '120px',
                        textAlign: 'left',
                    }}>
                        {t('commandPalette.searchPlaceholderShort')}
                    </span>
                </button>

                {/* Language */}
                <LanguageSwitcher />

                {/* Bell */}
                <NotificationBell />

                {/* Profile */}
                <div ref={profileRef} style={{ position: 'relative' }}>
                    <button
                        id="topbar-profile-btn"
                        onClick={() => setProfileOpen(v => !v)}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            background: dashboard.sidebarBg,
                            border: 'none',
                            cursor: 'pointer',
                            borderRadius: '20px',
                            padding: '5px 10px 5px 5px',
                            transition: 'background 0.15s',
                        }}
                        onMouseEnter={e => e.currentTarget.style.background = dashboard.sidebarActiveBg}
                        onMouseLeave={e => e.currentTarget.style.background = dashboard.sidebarBg}
                    >
                        {profile?.avatarUrl ? (
                            <img
                                src={profile.avatarUrl}
                                alt="Profile"
                                style={{
                                    width: '28px',
                                    height: '28px',
                                    borderRadius: '50%',
                                    objectFit: 'cover',
                                }}
                            />
                        ) : (
                            <div style={{
                                width: '28px',
                                height: '28px',
                                borderRadius: '50%',
                                background: `linear-gradient(135deg, ${brand.accent}, ${brand.primary})`,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}>
                                <span style={{
                                    fontFamily: 'Manrope, sans-serif',
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    color: '#fff',
                                }}>
                                    {profile?.displayName?.[0]?.toUpperCase() ?? 'U'}
                                </span>
                            </div>
                        )}
                        <span style={{
                            fontFamily: 'Inter, sans-serif',
                            fontSize: '13px',
                            fontWeight: 500,
                            color: brand.primary,
                            maxWidth: '90px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                        }}>
                            {profile?.displayName ?? 'Account'}
                        </span>
                        <ChevronDown size={12} color={brand.primary} style={{ opacity: 0.6 }} />
                    </button>

                    {profileOpen && (
                        <div style={{
                            position: 'absolute',
                            top: 'calc(100% + 8px)',
                            right: 0,
                            background: dashboard.menuBg,
                            borderRadius: '10px',
                            boxShadow: dashboard.menuShadow,
                            minWidth: '180px',
                            overflow: 'hidden',
                            zIndex: 200,
                        }}>
                            <div style={{ padding: '12px 16px', borderBottom: `1px solid ${brand.border}` }}>
                                <p style={{ margin: 0, fontFamily: 'Manrope, sans-serif', fontSize: '13px', fontWeight: 600, color: brand.primary }}>
                                    {profile?.displayName}
                                </p>
                                <p style={{ margin: '2px 0 0', fontFamily: 'Inter, sans-serif', fontSize: '12px', color: dashboard.sidebarInactiveText }}>
                                    {profile?.email}
                                </p>
                            </div>
                            <div style={{ padding: '6px' }}>
                                {[
                                    { icon: <User size={14} />, labelKey: 'commandPalette.accountSettings', onClick: () => { setProfileOpen(false); navigate('/dashboard/account'); } },
                                    { icon: <Building2 size={14} />, labelKey: 'nav.switchWorkspace', onClick: () => { setProfileOpen(false); setWorkspacePickerOpen(true); } },
                                ].map(item => (
                                    <button key={item.labelKey} onClick={item.onClick} style={menuItemStyle(false)}>
                                        {item.icon}
                                        <span>{t(item.labelKey)}</span>
                                    </button>
                                ))}
                                <button onClick={handleLogout} style={menuItemStyle(true)}>
                                    <LogOut size={14} />
                                    <span>{t('nav.signOut')}</span>
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </header>
        {workspacePickerOpen && (
            <WorkspacePickerPopup
                onClose={() => setWorkspacePickerOpen(false)}
                onSwitched={() => { setWorkspacePickerOpen(false); navigate('/dashboard'); }}
            />
        )}
        </>
    );
}

const iconBtnStyle = {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    width: '34px',
    height: '34px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: '8px',
    transition: 'background 0.15s',
};

function menuItemStyle(danger) {
    return {
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        width: '100%',
        background: 'none',
        border: 'none',
        cursor: 'pointer',
        padding: '9px 12px',
        borderRadius: '6px',
        fontFamily: 'Inter, sans-serif',
        fontSize: '13px',
        color: danger ? dashboard.menuDanger : brand.primary,
        textAlign: 'left',
        transition: 'background 0.12s',
    };
}
