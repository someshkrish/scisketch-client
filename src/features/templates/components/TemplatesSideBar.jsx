import { useState } from 'react';
import { brand, dashboard } from '@/theme/colors';
import { PenTool, Image, Users, HelpCircle, Database, Mail, Wand2, ChevronDown } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth';
import { useI18n } from '@/features/i18n';
import { ConfirmDialog } from '@/components/ui';
import TryEditorMenu from '@/features/sketch/components/TryEditorMenu';

// Mirrors SupportPage.jsx's SUPPORT_EMAIL -- keep the two in sync if it ever changes.
const SUPPORT_EMAIL = 'scisketchio.dev@gmail.com';

export default function TemplatesSideBar({
    activeTab,
    setActiveTab
}) {
    const navigate = useNavigate();
    const { status } = useAuth();
    const { t } = useI18n();
    // Creators (GET /api/creator/v1) and Storage (/dashboard/storage) both require a
    // session -- Creators 401s outright for an anonymous caller (no @GuestAccessible
    // annotation server-side) and Storage just bounces to /login -- so both are hidden
    // entirely on the public template gallery rather than left as dead ends.
    const isAnonymous = status === 'anonymous';
    const [showAnonHelp, setShowAnonHelp] = useState(false);
    const discoverItems = [
        { id: 'illustrations', label: t('sketchGrid.category.illustrations'), icon: PenTool },
        { id: 'posters',       label: t('sketchGrid.category.posters'),       icon: Image },
        ...(isAnonymous ? [] : [{ id: 'creators', label: t('templates.creators'), icon: Users }]),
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
            {/* "Try our editor" -- anonymous-only entry point into the funnel (see
                DOCUMENTATION.md §12): opens the illustration/poster editor with no
                account, a local-only draft, and signup only requested later on. */}
            {isAnonymous && (
                <div style={{ marginBottom: '20px', flexShrink: 0 }}>
                    <TryEditorMenu
                        menuWidth="100%"
                        fullWidth
                        renderTrigger={({ open, toggle }) => (
                            <button
                                onClick={toggle}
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
                                    padding: '10px 14px',
                                    fontFamily: 'Manrope, sans-serif',
                                    fontWeight: 600,
                                    fontSize: '13px',
                                    letterSpacing: '-0.01em',
                                }}
                            >
                                <Wand2 size={16} strokeWidth={2.5} />
                                <span style={{ flex: 1, textAlign: 'left' }}>{t('templates.tryOurEditor')}</span>
                                <ChevronDown size={13} style={{ opacity: 0.7, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.18s' }} />
                            </button>
                        )}
                    />
                </div>
            )}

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
                    {t('templates.discover')}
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
                <button onClick={() => (isAnonymous ? setShowAnonHelp(true) : navigate('/dashboard/support'))} style={{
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
                    <span>{t('nav.helpCenter')}</span>
                </button>
                {!isAnonymous && (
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
                        <span>{t('nav.storage')}</span>
                    </button>
                )}
            </div>

            {/* Anonymous visitors have no account/session to view support tickets under
                (SupportPage lives behind ProtectedAppLayout) -- so rather than bouncing them
                to signup off a "Help Center" click, show the same mailto: directly here. */}
            <ConfirmDialog
                visible={showAnonHelp}
                variant="default"
                title={t('templates.helpDialog.title')}
                message={
                    <>
                        {t('templates.helpDialog.message')}
                        <br />
                        <a
                            href={`mailto:${SUPPORT_EMAIL}`}
                            style={{ color: brand.accent, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '6px', marginTop: '10px' }}
                        >
                            <Mail size={14} /> {SUPPORT_EMAIL}
                        </a>
                    </>
                }
                onBackdropClick={() => setShowAnonHelp(false)}
                actions={[{ label: t('common.gotIt'), variant: 'primary', onClick: () => setShowAnonHelp(false) }]}
            />
        </aside>
    );
}
