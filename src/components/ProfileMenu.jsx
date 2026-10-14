import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LogOut, Settings, Building2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth';
import { useI18n } from '@/features/i18n';
import { WorkspacePickerPopup } from '@/features/organization';
import { runGuarded } from '@/utils/unsavedChangesGuard';
import { brand, profile as profileColors } from '@/theme/colors';

function getInitials(name) {
    if (!name) return 'SS';
    return name
        .split(/\s+/)
        .slice(0, 2)
        .map(part => part.charAt(0).toUpperCase())
        .join('');
}

export default function ProfileMenu({ profile, className = '', screenRightOffset = 16 }) {
    const navigate = useNavigate();
    const { logout } = useAuth();
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const [workspacePickerOpen, setWorkspacePickerOpen] = useState(false);
    const menuRef = useRef(null);
    const buttonRef = useRef(null);
    const panelRef = useRef(null);
    const [panelPosition, setPanelPosition] = useState({ top: 0, right: screenRightOffset });

    useEffect(() => {
        const handlePointerDown = (event) => {
            const insideButton = menuRef.current?.contains(event.target);
            const insidePanel = panelRef.current?.contains(event.target);
            if (!insideButton && !insidePanel) {
                setOpen(false);
            }
        };

        document.addEventListener('mousedown', handlePointerDown);
        return () => document.removeEventListener('mousedown', handlePointerDown);
    }, []);

    useEffect(() => {
        if (!open) return undefined;

        const updatePanelPosition = () => {
            const rect = buttonRef.current?.getBoundingClientRect();
            if (!rect) return;

            setPanelPosition({
                top: rect.bottom + 10,
                right: screenRightOffset,
            });
        };

        updatePanelPosition();
        window.addEventListener('resize', updatePanelPosition);
        window.addEventListener('scroll', updatePanelPosition, true);

        return () => {
            window.removeEventListener('resize', updatePanelPosition);
            window.removeEventListener('scroll', updatePanelPosition, true);
        };
    }, [open, screenRightOffset]);

    const handleLogout = () => {
        setOpen(false);
        // Signing out from inside the editor would drop unsaved work, so it goes through the page's
        // leave guard (save first, or the leave dialog); elsewhere there is no guard and it runs at once.
        runGuarded(async () => {
            try {
                await logout();
            } catch {
                // The session is already gone server-side (e.g. expired, so the call 403s); logout()'s finally
                // has cleared the local auth state, so carry on to the login page.
            }
            navigate('/login', { replace: true });
        });
    };

    const goToAccountSettings = () => {
        setOpen(false);
        runGuarded(() => navigate('/dashboard/account'));
    };

    const openSwitchWorkspace = () => {
        setOpen(false);
        runGuarded(() => setWorkspacePickerOpen(true));
    };

    return (
        <div className={`relative z-[60] ${className}`} ref={menuRef}>
            <button
                ref={buttonRef}
                type="button"
                onClick={() => setOpen(prev => !prev)}
                aria-label={t('common.openProfileMenu')}
                className="flex h-[32px] w-[32px] items-center justify-center rounded-full backdrop-blur-xl transition-transform"
                style={{
                    background: profileColors.chipBg,
                    border: `1px solid ${profileColors.chipBorder}`,
                    boxShadow: `0 4px 12px ${profileColors.chipShadow}`,
                }}
            >
                {profile?.avatarUrl ? (
                    <img
                        src={profile.avatarUrl}
                        alt={t('common.profileAvatarAlt')}
                        className="h-[26px] w-[26px] rounded-full object-cover shrink-0"
                    />
                ) : (
                    <div
                        className="h-[26px] w-[26px] rounded-full flex shrink-0 items-center justify-center text-[0.7rem] font-semibold"
                        style={{
                            background: `linear-gradient(135deg, ${brand.primary} 0%, ${brand.accent} 100%)`,
                            color: brand.white,
                        }}
                    >
                        {getInitials(profile?.displayName)}
                    </div>
                )}
            </button>

            {open && createPortal(
                    <div
                        ref={panelRef}
                        className="fixed w-[280px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border z-[140]"
                        style={{
                            top: panelPosition.top,
                            right: panelPosition.right,
                            background: profileColors.menuBg,
                            borderColor: profileColors.menuBorder,
                            boxShadow: `0 26px 82px ${profileColors.menuShadow}`,
                        }}
                    >
                        <div
                            className="px-4 py-4"
                            style={{ background: `linear-gradient(180deg, ${profileColors.menuHeaderBg} 0%, ${profileColors.menuBg} 100%)` }}
                        >
                            <div className="flex items-center gap-3">
                                {profile?.avatarUrl ? (
                                    <img
                                        src={profile.avatarUrl}
                                        alt={t('common.profileAvatarAlt')}
                                        className="h-12 w-12 rounded-full object-cover shrink-0"
                                    />
                                ) : (
                                    <div
                                        className="h-12 w-12 rounded-full flex shrink-0 items-center justify-center text-[0.9rem] font-semibold"
                                        style={{
                                            background: `linear-gradient(135deg, ${brand.primary} 0%, ${brand.accent} 100%)`,
                                            color: brand.white,
                                        }}
                                    >
                                        {getInitials(profile?.displayName)}
                                    </div>
                                )}
                                <div className="min-w-0">
                                    <div className="truncate text-[0.88rem] font-semibold" style={{ color: profileColors.menuText }}>
                                        {profile?.displayName}
                                    </div>
                                    <div className="mt-0.5 truncate text-[0.7rem]" style={{ color: profileColors.menuSubtext }}>
                                        {profile?.email}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="mx-4 h-px" style={{ background: profileColors.menuRule }} />

                        <div className="px-2 py-2">
                            {[
                                { icon: <Settings className="w-3.5 h-3.5" />, label: t('commandPalette.accountSettings'), onClick: goToAccountSettings },
                                { icon: <Building2 className="w-3.5 h-3.5" />, label: t('nav.switchWorkspace'), onClick: openSwitchWorkspace },
                            ].map(item => (
                                <button
                                    key={item.label}
                                    type="button"
                                    onClick={item.onClick}
                                    className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-[0.8rem] font-medium transition-colors text-left"
                                    style={{ background: 'transparent', color: profileColors.menuText }}
                                    onMouseEnter={(event) => { event.currentTarget.style.background = profileColors.menuItemHoverBg; }}
                                    onMouseLeave={(event) => { event.currentTarget.style.background = 'transparent'; }}
                                >
                                    {item.icon}
                                    <span>{item.label}</span>
                                </button>
                            ))}
                        </div>

                        <div className="mx-4 h-px" style={{ background: profileColors.menuRule }} />

                        <div className="px-4 py-3">
                            <button
                                type="button"
                                onClick={handleLogout}
                                className="w-full flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-[0.85rem] font-semibold transition-colors"
                                style={{
                                    background: profileColors.actionBg,
                                    color: profileColors.actionText,
                                }}
                                onMouseEnter={(event) => {
                                    event.currentTarget.style.background = profileColors.actionHover;
                                }}
                                onMouseLeave={(event) => {
                                    event.currentTarget.style.background = profileColors.actionBg;
                                }}
                            >
                                <LogOut className="w-3.5 h-3.5" />
                                {t('nav.signOut')}
                            </button>
                        </div>
                    </div>,
                    document.body
                )}

            {workspacePickerOpen && createPortal(
                <WorkspacePickerPopup
                    onClose={() => setWorkspacePickerOpen(false)}
                    onSwitched={() => { setWorkspacePickerOpen(false); navigate('/dashboard'); }}
                />,
                document.body
            )}
        </div>
    );
}
