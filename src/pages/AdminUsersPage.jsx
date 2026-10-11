import { useEffect, useState } from 'react';
import { Users as UsersIcon, ShieldCheck, ShieldOff } from 'lucide-react';
import { dashboard, brand } from '@/theme/colors';
import { ConfirmDialog, CustomDropdown } from '@/components/ui';
import { useAuth } from '@/features/auth';
import { useI18n } from '@/features/i18n';
import { listUsers, updateUserRole, listPlans, updateUserPlan } from '@/services';

export default function AdminUsersPage() {
    const { t } = useI18n();
    const { profile } = useAuth();
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const [pendingChange, setPendingChange] = useState(null); // { user, nextRole }
    const [changeBusy, setChangeBusy] = useState(false);
    const [changeError, setChangeError] = useState(null);

    // Phase 4b -- plan assignment. Plans come from the server rather than a
    // hardcoded list, so retuning them stays a data change.
    const [plans, setPlans] = useState([]);
    const [planBusyUserId, setPlanBusyUserId] = useState(null);
    const [planError, setPlanError] = useState(null);

    const load = async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await listUsers();
            setUsers(data);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, []);

    useEffect(() => {
        listPlans().then(setPlans).catch((err) => setPlanError(err.message));
    }, []);

    const handlePlanChange = async (user, planCode) => {
        setPlanError(null);
        setPlanBusyUserId(user.id);
        try {
            // Empty string from the <select> means "no explicit assignment" --
            // send null so the server clears it and the account falls back to
            // entitlements.default-plan.
            const updated = await updateUserPlan(user.id, planCode || null);
            setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
        } catch (err) {
            setPlanError(err.message);
        } finally {
            setPlanBusyUserId(null);
        }
    };

    const requestRoleChange = (user, nextRole) => {
        setChangeError(null);
        setPendingChange({ user, nextRole });
    };

    const confirmRoleChange = async () => {
        if (!pendingChange) return;
        setChangeBusy(true);
        setChangeError(null);
        try {
            const updated = await updateUserRole(pendingChange.user.id, pendingChange.nextRole);
            setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
            setPendingChange(null);
        } catch (err) {
            setChangeError(err.message);
        } finally {
            setChangeBusy(false);
        }
    };

    const isSelf = (u) => u.id === profile?.id;

    return (
        <>
        <div style={{
            flex: 1,
            minHeight: 0,
            paddingBottom: '48px',
            boxSizing: 'border-box',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
        }}>
                <div style={{ width: '100%', maxWidth: '780px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                        <UsersIcon size={20} color={dashboard.sectionTitle} strokeWidth={1.75} />
                        <h2 style={{
                            margin: 0,
                            fontFamily: 'Manrope, sans-serif',
                            fontWeight: 700,
                            fontSize: '18px',
                            color: dashboard.sectionTitle,
                            letterSpacing: '-0.01em',
                        }}>
                            {t('admin.users.title')}
                        </h2>
                    </div>
                    <p style={{
                        margin: '4px 0 24px',
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '13px',
                        color: dashboard.sectionSubtitle,
                    }}>
                        {t('admin.users.description')}
                    </p>

                    {planError && (
                        <div style={{
                            padding: '12px 16px', marginBottom: '16px',
                            background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '10px',
                            color: '#B91C1C', fontSize: '13px',
                        }}>
                            {planError}
                        </div>
                    )}

                    {error && (
                        <div style={{
                            padding: '12px 16px', marginBottom: '16px',
                            background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '10px',
                            color: '#B91C1C', fontSize: '13px',
                        }}>
                            {error}
                        </div>
                    )}

                    {loading ? (
                        <div style={{ textAlign: 'center', color: dashboard.sectionSubtitle, padding: '48px 0', fontSize: '13px' }}>
                            {t('common.loadingEllipsis')}
                        </div>
                    ) : (
                        <div style={{
                            background: '#FFFFFF',
                            border: `1px solid ${dashboard.placeholderBorder}`,
                            borderRadius: '14px',
                            overflow: 'hidden',
                        }}>
                            {users.map((u, i) => {
                                const isAdmin = u.role === 'ADMIN';
                                return (
                                    <div
                                        key={u.id}
                                        style={{
                                            display: 'flex', alignItems: 'center', gap: '14px',
                                            padding: '12px 16px',
                                            borderTop: i === 0 ? 'none' : `1px solid ${dashboard.placeholderBorder}`,
                                        }}
                                    >
                                        <div style={{
                                            width: '32px', height: '32px', borderRadius: '50%',
                                            background: dashboard.sidebarActiveBg,
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            flexShrink: 0, fontSize: '13px', fontWeight: 700, color: brand.primary,
                                        }}>
                                            {(u.displayName || u.email || '?').charAt(0).toUpperCase()}
                                        </div>

                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={{
                                                fontSize: '13px', fontWeight: 600, color: dashboard.sectionTitle,
                                                display: 'flex', alignItems: 'center', gap: '6px',
                                            }}>
                                                {u.displayName || u.email}
                                                {isSelf(u) && (
                                                    <span style={{
                                                        fontSize: '10px', fontWeight: 600, color: dashboard.sectionSubtitle,
                                                        border: `1px solid ${dashboard.placeholderBorder}`, borderRadius: '5px',
                                                        padding: '1px 6px',
                                                    }}>{t('admin.users.you')}</span>
                                                )}
                                            </div>
                                            <div style={{ fontSize: '11.5px', color: dashboard.sectionSubtitle, marginTop: '2px' }}>
                                                {u.email}
                                            </div>
                                        </div>

                                        <span style={{
                                            display: 'flex', alignItems: 'center', gap: '5px',
                                            fontSize: '11px', fontWeight: 700, letterSpacing: '.03em', textTransform: 'uppercase',
                                            padding: '4px 10px', borderRadius: '999px',
                                            background: isAdmin ? '#ECFDF5' : dashboard.sidebarActiveBg,
                                            color: isAdmin ? '#059669' : dashboard.sectionSubtitle,
                                            flexShrink: 0,
                                        }}>
                                            {isAdmin ? <ShieldCheck size={12} /> : <ShieldOff size={12} />}
                                            {isAdmin ? t('admin.users.roleAdmin') : t('admin.users.roleUser')}
                                        </span>

                                        {/* Phase 4b -- plan assignment. Shown for admins too, and
                                            deliberately not hidden: an ADMIN's plan row is real data
                                            that just happens to be bypassed by the resolver, and
                                            pretending it doesn't exist would misrepresent the model. */}
                                        <div
                                            style={{ width: '140px', flexShrink: 0 }}
                                            title={isAdmin
                                                ? t('admin.users.planAdminTooltip')
                                                : t('admin.users.planAssignTooltip')}
                                        >
                                            <CustomDropdown
                                                options={[
                                                    { value: '', label: t('admin.users.planDefault') },
                                                    ...plans.map((p) => ({ value: p.code, label: p.name })),
                                                ]}
                                                value={u.planCode || ''}
                                                onChange={(code) => handlePlanChange(u, code)}
                                                disabled={planBusyUserId === u.id}
                                                itemClassName="text-xs"
                                                menuAlign="end"
                                                menuWidth={180}
                                                buttonClassName="!h-[30px] !px-2 !rounded-lg !text-xs !font-medium !bg-white"
                                                buttonStyle={{
                                                    border: `1px solid ${dashboard.placeholderBorder}`,
                                                    color: isAdmin ? '#94A3B8' : brand.primary,
                                                }}
                                            />
                                        </div>

                                        <button
                                            onClick={() => requestRoleChange(u, isAdmin ? 'USER' : 'ADMIN')}
                                            disabled={isAdmin && isSelf(u)}
                                            title={isAdmin && isSelf(u) ? t('admin.users.cannotDemoteSelf') : undefined}
                                            style={{
                                                padding: '6px 14px',
                                                border: `1px solid ${dashboard.placeholderBorder}`, borderRadius: '8px',
                                                background: '#FFFFFF',
                                                color: (isAdmin && isSelf(u)) ? '#CBD5E1' : brand.primary,
                                                cursor: (isAdmin && isSelf(u)) ? 'not-allowed' : 'pointer',
                                                fontSize: '12px', fontWeight: 600, fontFamily: 'Inter, sans-serif',
                                                flexShrink: 0,
                                            }}
                                        >
                                            {isAdmin ? t('admin.users.demoteButton') : t('admin.users.promoteButton')}
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
        </div>

            <ConfirmDialog
                visible={!!pendingChange}
                title={pendingChange?.nextRole === 'ADMIN' ? t('admin.users.promoteTitle') : t('admin.users.demoteTitle')}
                message={
                    changeError
                        ? changeError
                        : pendingChange?.nextRole === 'ADMIN'
                            ? t('admin.users.promoteMessage', { name: pendingChange?.user?.displayName || pendingChange?.user?.email })
                            : t('admin.users.demoteMessage', { name: pendingChange?.user?.displayName || pendingChange?.user?.email })
                }
                variant={changeError ? 'error' : 'warning'}
                saving={changeBusy}
                actions={[
                    { label: t('common.cancel'), onClick: () => { setPendingChange(null); setChangeError(null); }, variant: 'secondary' },
                    { label: pendingChange?.nextRole === 'ADMIN' ? t('admin.users.promoteConfirm') : t('admin.users.demoteConfirm'), onClick: confirmRoleChange, variant: pendingChange?.nextRole === 'ADMIN' ? 'primary' : 'danger' },
                ]}
                onBackdropClick={() => { if (!changeBusy) { setPendingChange(null); setChangeError(null); } }}
            />
        </>
    );
}
