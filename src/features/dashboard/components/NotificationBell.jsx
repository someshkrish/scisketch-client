import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, UserPlus, UserMinus, LogOut, Check, X as XIcon } from 'lucide-react';
import { brand, dashboard, feedback } from '@/theme/colors';
import { getUnreadCount, getNotifications, markAllRead } from '@/services';
import { useI18n } from '@/features/i18n';

const POLL_INTERVAL_MS = 25_000;

// Only ORG_JOIN_REQUEST is currently actionable -- the backend deliberately never sends a
// route/link string (so a future route rename can't orphan old notifications), so the
// type -> route mapping lives here, client-side, same spirit as OrganizationSettingsPage's
// FALLBACK_* comment about not duplicating server-owned display logic.
const ROUTE_BY_TYPE = {
    ORG_JOIN_REQUEST: (n) => `/organizations/${n.relatedOrgId}/join-requests/${n.relatedEntityId}`,
};

// The backend stores no display text at all (see Notification.java) -- just `type` and
// `params`, the values that type's translation interpolates. One key per type, resolved
// via t(key, params) so a notification's wording follows the viewer's chosen language.
const MESSAGE_KEY_BY_TYPE = {
    ORG_JOIN_REQUEST: 'notification.orgJoinRequest',
    ORG_JOIN_APPROVED: 'notification.orgJoinApproved',
    ORG_JOIN_REJECTED: 'notification.orgJoinRejected',
    ORG_MEMBER_REMOVED: 'notification.orgMemberRemoved',
    ORG_MEMBER_LEFT: 'notification.orgMemberLeft',
};

function timeAgo(iso, t) {
    if (!iso) return '';
    const ms = Date.now() - new Date(iso).getTime();
    if (Number.isNaN(ms) || ms < 0) return t('notification.justNow');
    const mins = Math.floor(ms / 60_000);
    if (mins < 1) return t('notification.justNow');
    if (mins < 60) return t('notification.minutesAgo', { count: mins });
    const hours = Math.floor(mins / 60);
    if (hours < 24) return t('notification.hoursAgo', { count: hours });
    const days = Math.floor(hours / 24);
    return t('notification.daysAgo', { count: days });
}

function NotificationIcon({ type }) {
    if (type === 'ORG_JOIN_REQUEST') {
        return (
            <div style={{ width: '34px', height: '34px', borderRadius: '50%', background: brand.secondary, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <UserPlus size={15} color={brand.primary} />
            </div>
        );
    }
    if (type === 'ORG_JOIN_REJECTED' || type === 'ORG_MEMBER_REMOVED') {
        return (
            <div style={{ width: '34px', height: '34px', borderRadius: '50%', background: feedback.error.bgLight, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {type === 'ORG_MEMBER_REMOVED' ? <UserMinus size={15} color={feedback.error.text} /> : <XIcon size={15} color={feedback.error.text} />}
            </div>
        );
    }
    if (type === 'ORG_MEMBER_LEFT') {
        return (
            <div style={{ width: '34px', height: '34px', borderRadius: '50%', background: brand.secondary, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <LogOut size={15} color={brand.primary} />
            </div>
        );
    }
    // ORG_JOIN_APPROVED and any other informational type.
    return (
        <div style={{ width: '34px', height: '34px', borderRadius: '50%', background: feedback.success.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Check size={16} color={feedback.success.accent} strokeWidth={2.4} />
        </div>
    );
}

function NotificationRow({ n, onReview }) {
    const { t } = useI18n();
    const isActionable = n.type === 'ORG_JOIN_REQUEST';
    const isPendingAction = isActionable && !n.resolved;
    const messageKey = MESSAGE_KEY_BY_TYPE[n.type];

    return (
        <div style={{
            display: 'flex', gap: '12px', padding: '14px 20px',
            borderBottom: `1px solid rgba(209,213,208,0.5)`,
            background: !n.read && isPendingAction ? 'rgba(47,143,106,0.06)' : 'transparent',
            opacity: n.resolved ? 0.6 : 1,
        }}>
            <NotificationIcon type={n.type} />
            <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {!n.read && (
                        <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: brand.accent, flexShrink: 0 }} />
                    )}
                    <span style={{
                        fontFamily: 'Inter, sans-serif',
                        fontWeight: !n.read ? 700 : 500,
                        fontSize: '13px',
                        color: n.resolved ? dashboard.sidebarInactiveText : brand.primary,
                    }}>
                        {messageKey ? t(messageKey, n.params) : ''}
                    </span>
                </div>
                <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '11px', color: dashboard.sidebarInactiveText, marginTop: '4px' }}>
                    {timeAgo(n.createdAt, t)}
                </div>
            </div>
            {isPendingAction && (
                <button
                    onClick={() => onReview(n)}
                    style={{
                        alignSelf: 'center', background: brand.primary, color: '#fff', border: 'none',
                        borderRadius: '14px', padding: '6px 14px', fontFamily: 'Inter, sans-serif',
                        fontWeight: 600, fontSize: '12px', cursor: 'pointer', flexShrink: 0,
                    }}
                >
                    {t('notification.review')}
                </button>
            )}
            {isActionable && n.resolved && (
                <span style={{ alignSelf: 'center', fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '11px', color: dashboard.sidebarInactiveText, flexShrink: 0 }}>
                    {t('notification.handled')}
                </span>
            )}
        </div>
    );
}

/**
 * Bell icon + unread-dot badge + notification panel, mounted in TopNavBar. Polls the unread
 * count periodically so the badge stays live even if the user never opens the panel; opening
 * the panel marks everything currently unread as read in one shot (per the backend contract)
 * and loads the feed.
 */
export default function NotificationBell() {
    const { t } = useI18n();
    const navigate = useNavigate();
    const [unreadCount, setUnreadCount] = useState(0);
    const [panelOpen, setPanelOpen] = useState(false);
    const [notifications, setNotifications] = useState([]);
    const [notifLoading, setNotifLoading] = useState(false);
    const [notifError, setNotifError] = useState(null);
    const panelRef = useRef(null);

    useEffect(() => {
        let cancelled = false;
        const poll = () => {
            getUnreadCount()
                .then((data) => { if (!cancelled) setUnreadCount(data?.count ?? 0); })
                .catch(() => { /* offline/dev-without-backend — badge just stays at its last known value */ });
        };
        poll();
        const id = setInterval(poll, POLL_INTERVAL_MS);
        return () => { cancelled = true; clearInterval(id); };
    }, []);

    useEffect(() => {
        function handleClickOutside(e) {
            if (panelRef.current && !panelRef.current.contains(e.target)) {
                setPanelOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const openPanel = () => {
        setPanelOpen(true);
        setNotifLoading(true);
        setNotifError(null);
        // Mark-read fires the moment the panel opens (not per-item, not tied to "Review") —
        // fire-and-forget against the list fetch so a slow mark-read call doesn't stall the feed.
        markAllRead().then(() => setUnreadCount(0)).catch(() => {});
        getNotifications({ page: 0, size: 20 })
            .then((data) => setNotifications(Array.isArray(data?.content) ? data.content : []))
            .catch((err) => setNotifError(err.message))
            .finally(() => setNotifLoading(false));
    };

    const togglePanel = () => {
        if (panelOpen) {
            setPanelOpen(false);
        } else {
            openPanel();
        }
    };

    const handleReview = (n) => {
        const routeFn = ROUTE_BY_TYPE[n.type];
        if (!routeFn) return;
        setPanelOpen(false);
        navigate(routeFn(n));
    };

    return (
        <div ref={panelRef} style={{ position: 'relative' }}>
            <button onClick={togglePanel} style={iconBtnStyle}>
                <Bell size={16} color={brand.primary} />
                {unreadCount > 0 && (
                    <span style={{
                        position: 'absolute', top: '6px', right: '6px', width: '9px', height: '9px',
                        borderRadius: '50%', background: brand.primary, boxShadow: '0 0 0 2px #fff',
                    }} />
                )}
            </button>

            {panelOpen && (
                <div style={{
                    position: 'absolute', top: 'calc(100% + 10px)', right: 0, width: '400px',
                    maxHeight: '50vh', borderRadius: '18px',
                    background: dashboard.menuBg,
                    border: `1px solid ${dashboard.placeholderBorder}`,
                    boxShadow: '0 24px 48px -12px rgba(24,29,26,0.22), 0 8px 24px rgba(24,29,26,0.12)',
                    display: 'flex', flexDirection: 'column', overflow: 'hidden', zIndex: 300,
                }}>
                    <div style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        padding: '16px 20px', borderBottom: `1px solid ${dashboard.placeholderBorder}`, flexShrink: 0,
                    }}>
                        <span style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '16px', color: brand.primary }}>
                            {t('notification.title')}
                        </span>
                        <span
                            onClick={() => { markAllRead().catch(() => {}); setUnreadCount(0); }}
                            style={{ fontFamily: 'Inter, sans-serif', fontWeight: 500, fontSize: '12px', color: brand.accent, cursor: 'pointer' }}
                        >
                            {t('notification.markAllRead')}
                        </span>
                    </div>

                    <div style={{ flex: 1, overflowY: 'auto' }}>
                        {notifLoading ? (
                            <div style={{ padding: '20px', fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: dashboard.sidebarInactiveText, textAlign: 'center' }}>
                                {t('common.loadingEllipsis')}
                            </div>
                        ) : notifError ? (
                            <div style={{ padding: '20px', fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: '#B91C1C', textAlign: 'center' }}>
                                {notifError}
                            </div>
                        ) : notifications.length === 0 ? (
                            <div style={{ padding: '32px 20px', fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: dashboard.sidebarInactiveText, textAlign: 'center' }}>
                                {t('notification.allCaughtUp')}
                            </div>
                        ) : (
                            notifications.map((n) => (
                                <NotificationRow key={n.id} n={n} onReview={handleReview} />
                            ))
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

const iconBtnStyle = {
    position: 'relative',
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
