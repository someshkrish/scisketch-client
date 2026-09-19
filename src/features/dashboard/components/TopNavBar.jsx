import { useState, useRef, useEffect } from 'react';
import { Search } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';
import { useAuth } from '@/features/auth';
import { useCommandPalette } from '@/features/commandPalette';
import { useI18n, LanguageSwitcher } from '@/features/i18n';
import { useNavigate, useLocation } from 'react-router-dom';
import NotificationBell from './NotificationBell';
import ProfileMenu from '@/components/ProfileMenu';

export default function TopNavBar() {
    const { profile } = useAuth();
    const { openPalette } = useCommandPalette();
    const { t } = useI18n();
    const navigate = useNavigate();
    const location = useLocation();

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

    return (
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
                {profile && <ProfileMenu profile={profile} screenRightOffset={16} />}
            </div>
        </header>
    );
}

