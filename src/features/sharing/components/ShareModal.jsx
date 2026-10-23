import { useEffect, useState } from 'react';
import { X, Building2, Link2, Copy, Check, ChevronRight, ChevronDown } from 'lucide-react';
import { brand, dashboard, feedback } from '@/theme/colors';
import { useOrganization, OrgMemberPicker } from '@/features/organization';
import { ConfirmDialog, CustomDropdown } from '@/components/ui';
import { useI18n } from '@/features/i18n';
import {
    listShares, createShare, revokeShare, downgradeShare,
    getShareLink, createShareLink, revokeShareLink, listRevisions,
} from '@/services';
import FinalRevisionBanner from '@/features/sketch/revisions/FinalRevisionBanner';

// buttonClassName presets for CustomDropdown -- see src/components/ui/context.md
// ("use CustomDropdown, not a raw <select>, for any single-choice control"). One
// size for the two prominent pickers (add-people permission, general-access tier),
// one compact size for the two per-row pickers (inline in "People with access" /
// the expanded general-access permission).
const DROPDOWN_CLASS = 'border border-gray-200 bg-white rounded-lg px-3 py-2 text-[13px] font-semibold text-gray-800 hover:border-gray-300 focus:border-[#2F8F6A] transition-colors font-sans w-full h-[38px] flex items-center justify-between';
const DROPDOWN_CLASS_COMPACT = 'border-none bg-gray-50 rounded-lg px-2 py-1.5 text-[12px] font-semibold text-gray-800 hover:bg-gray-100 transition-colors font-sans w-full flex items-center justify-between';

// Same two-line pure function used elsewhere in this codebase (WorkspacePickerCard.jsx,
// JoinRequestReviewPage.jsx, OrgMemberPicker.jsx) -- kept local rather than extracted.
function initialsOf(name) {
    const words = (name || '?').trim().split(/\s+/);
    return words.length > 1
        ? (words[0][0] + words[words.length - 1][0]).toUpperCase()
        : words[0].slice(0, 2).toUpperCase();
}

const PERMISSION_RANK = { VIEW: 0, EDIT: 1 };

/** One shimmering placeholder bar, sized to stand in for a specific piece of real content. */
function SkeletonBar({ width, height = 10, radius = 4, style }) {
    return (
        <div
            className="animate-pulse"
            style={{ width, height, borderRadius: radius, background: dashboard.searchBg, ...style }}
        />
    );
}

/**
 * Approximates the loaded modal's layout (same row heights/widths as the real
 * "Add people" / "People with access" / "General access" sections) so opening
 * the modal doesn't pop from a small centered "Loading…" label straight to a
 * much taller filled-in body -- that size jump, doubled because shares and the
 * share-link fetch used to reveal in two separate stages, is what read as the
 * modal flickering open. Matching the shape keeps the dialog close to its final
 * height from the first frame.
 */
function ShareModalSkeleton() {
    return (
        <div>
            <SkeletonBar width="90px" style={{ marginBottom: '10px' }} />
            <div style={{ display: 'flex', gap: '8px' }}>
                <SkeletonBar width="100%" height={38} radius={10} style={{ flex: 1 }} />
                <SkeletonBar width="124px" height={38} radius={10} style={{ flexShrink: 0 }} />
            </div>
            <SkeletonBar width="220px" style={{ marginTop: '8px' }} />

            <SkeletonBar width="130px" style={{ marginTop: '28px', marginBottom: '14px' }} />
            {[0, 1].map((i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 0' }}>
                    <SkeletonBar width="28px" height={28} radius={999} style={{ flexShrink: 0 }} />
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <SkeletonBar width="35%" />
                        <SkeletonBar width="55%" height={9} />
                    </div>
                    <SkeletonBar width="90px" height={26} radius={8} style={{ flexShrink: 0 }} />
                </div>
            ))}

            <div style={{ height: '1px', background: 'rgba(209,213,208,0.6)', margin: '20px 0 16px' }} />

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <SkeletonBar width="28px" height={28} radius={8} style={{ flexShrink: 0 }} />
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <SkeletonBar width="30%" />
                    <SkeletonBar width="65%" height={9} />
                </div>
            </div>
        </div>
    );
}

/**
 * The share dialog for one folder or sketch -- see FILE_FOLDER_SHARING_DESIGN.md.
 * One unified "add people" input (OrgMemberPicker doubles as the external-email path
 * too -- see that component) instead of stacking a separate search box, email field,
 * and a big org-share button all at once in front of the user. Sharing with everyone
 * at the org is confirmed first (ConfirmDialog), since it's the one action here with
 * the widest blast radius. "General access" (the public/org share-link tier -- see
 * SHARING_LINKS_DESIGN.md) is collapsed into a single settings-row by default and
 * expands in place, so it doesn't compete for attention with "People with access"
 * on every open.
 */
export default function ShareModal({ resourceType, resourceId, resourceName, onClose }) {
    const { activeOrgId, activeOrg } = useOrganization();
    const { t } = useI18n();
    const orgName = activeOrg?.name ?? t('sharing.yourOrganization');

    const PERMISSION_OPTIONS = [
        { value: 'VIEW', label: t('sharing.canView') },
        { value: 'EDIT', label: t('common.canEdit') },
    ];

    const [shares, setShares] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(null);

    const [permission, setPermission] = useState('VIEW');
    const [addError, setAddError] = useState(null);
    const [orgConfirmOpen, setOrgConfirmOpen] = useState(false);
    const [orgSharing, setOrgSharing] = useState(false);

    const [shareLink, setShareLink] = useState(null);
    const [linkLoading, setLinkLoading] = useState(true);
    const [linkError, setLinkError] = useState(null);
    const [linkBusy, setLinkBusy] = useState(false);
    const [copied, setCopied] = useState(false);
    const [generalAccessOpen, setGeneralAccessOpen] = useState(false);

    // `silent` skips the loading flag so a post-mutation refresh (add person,
    // change permission, remove) updates `shares` in place instead of swapping
    // the whole modal body out for the "Loading…" placeholder -- that ternary
    // unmounts/remounts every child below (dropdowns, the General access
    // section's open/closed state included), which read as the whole component
    // re-rendering on every share change.
    const load = ({ silent = false } = {}) => {
        if (!silent) setLoading(true);
        setLoadError(null);
        listShares(resourceType, resourceId)
            .then(setShares)
            .catch((err) => setLoadError(err.message))
            .finally(() => { if (!silent) setLoading(false); });
    };

    const loadLink = () => {
        setLinkLoading(true);
        getShareLink(resourceType, resourceId)
            .then(setShareLink)
            .catch((err) => setLinkError(err.message))
            .finally(() => setLinkLoading(false));
    };

    // Sharing a sketch whose owner chose a final revision: viewers see that revision, so say so. Only the owner has one to
    // report (and only illustrations have revisions), so for anyone else this quietly finds nothing.
    const [finalRevisionName, setFinalRevisionName] = useState(null);
    useEffect(() => {
        setFinalRevisionName(null);
        if (resourceType !== 'SKETCH') return;
        let current = true;
        listRevisions(resourceId)
            .then((res) => { if (current) setFinalRevisionName(res.revisions.find((r) => r.isFinal)?.name ?? null); })
            .catch(() => {});
        return () => { current = false; };
    }, [resourceType, resourceId]);

    useEffect(() => load(), [resourceType, resourceId]);
    useEffect(loadLink, [resourceType, resourceId]);

    // 'off' | 'org' | 'public' -- the three General Access tiers from the mockup.
    const linkTier = !shareLink ? 'off' : (shareLink.restrictedToOrg ? 'org' : 'public');

    const linkUrl = shareLink ? `${window.location.origin}/l/${shareLink.token}` : '';

    const handleLinkTierChange = async (tier) => {
        setLinkError(null);
        setCopied(false);
        setLinkBusy(true);
        try {
            if (tier === 'off') {
                await revokeShareLink(resourceType, resourceId);
                setShareLink(null);
            } else {
                const link = await createShareLink(resourceType, resourceId, {
                    permission: shareLink?.permission ?? 'VIEW',
                    restrictToOrgId: tier === 'org' ? activeOrgId : null,
                });
                setShareLink(link);
            }
        } catch (err) {
            setLinkError(err.message);
        } finally {
            setLinkBusy(false);
        }
    };

    const handleLinkPermissionChange = async (newPermission) => {
        setLinkError(null);
        setLinkBusy(true);
        try {
            const link = await createShareLink(resourceType, resourceId, {
                permission: newPermission,
                restrictToOrgId: shareLink?.restrictedToOrg?.id ?? null,
            });
            setShareLink(link);
        } catch (err) {
            setLinkError(err.message);
        } finally {
            setLinkBusy(false);
        }
    };

    const handleCopyLink = () => {
        navigator.clipboard?.writeText(linkUrl).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        });
    };

    // Shares and the share-link fetch on mount independently; gating on both
    // together means the modal reveals its whole body in one pass instead of
    // popping in twice (shares first, then the General access row a beat later)
    // -- that staggered reveal is what read as the modal "flickering" open.
    const initializing = loading || linkLoading;

    const userShares = shares.filter((s) => s.user);
    const orgShares = shares.filter((s) => s.org);
    const alreadySharedWithActiveOrg = orgShares.some((s) => s.org.id === activeOrgId);

    const handlePickMember = async (member) => {
        setAddError(null);
        try {
            await createShare(resourceType, resourceId, { userId: member.id, permission });
            load({ silent: true });
        } catch (err) {
            setAddError(err.message);
        }
    };

    /** The one place an "outside the org" share is attempted -- a 403 here means
     * the org's allowExternalSharing flag blocked it (AccessControlService.
     * assertSharingAllowed, enforced server-side on every grant, not just this one),
     * and `err.message` is already that exact, specific server message -- shown
     * as-is, not swallowed into a generic "failed to share" line. */
    const handleSelectEmail = async (email) => {
        setAddError(null);
        try {
            await createShare(resourceType, resourceId, { email, permission });
            load({ silent: true });
        } catch (err) {
            setAddError(err.message);
        }
    };

    const handleShareWithOrg = async () => {
        setAddError(null);
        setOrgSharing(true);
        try {
            await createShare(resourceType, resourceId, { orgId: activeOrgId, permission: 'VIEW' });
            setOrgConfirmOpen(false);
            load({ silent: true });
        } catch (err) {
            setOrgConfirmOpen(false);
            setAddError(err.message);
        } finally {
            setOrgSharing(false);
        }
    };

    const handleChangePermission = async (share, newPermission) => {
        if (newPermission === share.permission) return;
        try {
            if (PERMISSION_RANK[newPermission] < PERMISSION_RANK[share.permission]) {
                await downgradeShare(resourceType, share.id, newPermission);
            } else {
                await createShare(resourceType, resourceId, {
                    userId: share.user?.id,
                    orgId: share.org?.id,
                    permission: newPermission,
                });
            }
            load({ silent: true });
        } catch (err) {
            setAddError(err.message);
        }
    };

    // Confirmed via the app's own ConfirmDialog, not window.confirm -- consistent with
    // the org-wide-share confirm above rather than a jarring native browser popup.
    const [removeTarget, setRemoveTarget] = useState(null);
    const [removing, setRemoving] = useState(false);

    const handleRemove = async () => {
        if (!removeTarget) return;
        setRemoving(true);
        try {
            await revokeShare(resourceType, removeTarget.id, { cascade: true });
            setRemoveTarget(null);
            load({ silent: true });
        } catch (err) {
            setRemoveTarget(null);
            setAddError(err.message);
        } finally {
            setRemoving(false);
        }
    };

    return (
        // stopPropagation here, not just at the caller -- this is usually rendered via a
        // portal from inside a clickable card (SketchGrid.jsx), and React portals still
        // bubble through the *React* tree (not the DOM tree), so without this a click
        // anywhere in the dialog would also fire the card's own onClick underneath it.
        <div
            onClick={(e) => e.stopPropagation()}
            style={{ position: 'fixed', inset: 0, background: 'rgba(20,26,22,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
        >
            <div style={{ width: '520px', maxHeight: '85vh', overflowY: 'auto', background: '#FFFFFF', borderRadius: '20px', boxShadow: '0 24px 48px -8px rgba(24,29,26,0.28)', padding: '32px', position: 'relative' }}>
                <button onClick={onClose} style={{ position: 'absolute', top: '24px', right: '24px', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                    <X size={18} color={dashboard.sectionSubtitle} />
                </button>

                <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '18px', color: brand.primary, marginBottom: '20px', paddingRight: '24px' }}>
                    {t('sharing.shareTitle', { name: resourceName })}
                </div>

                {initializing ? (
                    <ShareModalSkeleton />
                ) : loadError ? (
                    <div style={{ textAlign: 'center', padding: '32px 0', fontFamily: 'Inter, sans-serif', fontSize: '13px', color: feedback.error.text }}>{loadError}</div>
                ) : (
                    <>
                        {finalRevisionName && (
                            <div style={{ marginBottom: '16px' }}>
                                <FinalRevisionBanner kind="share" name={finalRevisionName} />
                            </div>
                        )}
                        <div style={{ marginBottom: '6px', fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '11px', letterSpacing: '0.04em', textTransform: 'uppercase', color: dashboard.sectionSubtitle }}>
                            {t('sharing.addPeople')}
                        </div>

                        <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                            <div style={{ flex: 1 }}>
                                <OrgMemberPicker
                                    orgId={activeOrgId}
                                    orgName={orgName}
                                    onSelect={handlePickMember}
                                    onSelectEmail={handleSelectEmail}
                                    excludeIds={userShares.map((s) => s.user.id)}
                                />
                            </div>
                            <div style={{ width: '124px', flexShrink: 0 }}>
                                <CustomDropdown
                                    value={permission}
                                    onChange={setPermission}
                                    options={PERMISSION_OPTIONS}
                                    buttonClassName={DROPDOWN_CLASS}
                                    menuWidth={140}
                                    menuAlign="end"
                                />
                            </div>
                        </div>
                        <div style={{ fontSize: '11px', color: dashboard.sectionSubtitle, marginTop: '6px' }}>
                            {t('sharing.searchPrompt', { org: orgName })}
                        </div>

                        {addError && (
                            <div style={{ marginTop: '10px', padding: '10px 14px', background: feedback.error.bgLight, borderRadius: '10px', fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: feedback.error.text, lineHeight: 1.5 }}>
                                {addError}
                            </div>
                        )}

                        {!alreadySharedWithActiveOrg && activeOrgId && (
                            <button
                                onClick={() => setOrgConfirmOpen(true)}
                                style={{
                                    display: 'flex', alignItems: 'center', gap: '6px', marginTop: '12px',
                                    background: 'none', border: 'none', padding: 0,
                                    fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '12.5px', color: brand.accent,
                                    cursor: 'pointer',
                                }}
                            >
                                <Building2 size={13} />
                                {t('sharing.shareWithEveryoneAt', { org: orgName })}
                            </button>
                        )}

                        <div style={{ fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '11px', letterSpacing: '0.04em', textTransform: 'uppercase', color: dashboard.sectionSubtitle, marginTop: '24px', marginBottom: '10px' }}>
                            {t('sharing.peopleWithAccess')}
                        </div>

                        {shares.length === 0 ? (
                            <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: dashboard.sectionSubtitle, padding: '8px 0' }}>
                                {t('sharing.onlyYouHaveAccess')}
                            </div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                                {shares.map((share) => (
                                    <div key={share.id} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 0' }}>
                                        {share.user ? (
                                            <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: `linear-gradient(135deg, ${brand.accent}, ${brand.primary})`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                <span style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '11px', color: '#fff' }}>{initialsOf(share.user.name)}</span>
                                            </div>
                                        ) : (
                                            <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: brand.secondary, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                <Building2 size={14} color={brand.primary} />
                                            </div>
                                        )}
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '13px', color: brand.primary }}>
                                                {share.user ? share.user.name : t('sharing.everyoneAt', { org: share.org.name })}
                                            </div>
                                            <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: dashboard.sectionSubtitle }}>
                                                {share.user ? share.user.email : t('nav.organization')}
                                            </div>
                                        </div>
                                        <div style={{ width: '108px', flexShrink: 0 }}>
                                            <CustomDropdown
                                                value={share.permission}
                                                onChange={(val) => handleChangePermission(share, val)}
                                                options={PERMISSION_OPTIONS}
                                                buttonClassName={DROPDOWN_CLASS_COMPACT}
                                                menuWidth={140}
                                                menuAlign="end"
                                            />
                                        </div>
                                        <button
                                            onClick={() => setRemoveTarget(share)}
                                            title={t('sharing.removeAccess')}
                                            style={{ width: '24px', height: '24px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'none', border: 'none', cursor: 'pointer', flexShrink: 0 }}
                                        >
                                            <X size={13} color={dashboard.sectionSubtitle} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div style={{ height: '1px', background: 'rgba(209,213,208,0.6)', margin: '20px 0 16px' }} />

                        {/* Collapsed settings-row -- expands in place instead of a separate
                            always-open section, so this doesn't compete with "People with
                            access" for attention on every single open. */}
                        <button
                                    onClick={() => setGeneralAccessOpen((v) => !v)}
                                    style={{
                                        display: 'flex', alignItems: 'center', gap: '12px', width: '100%',
                                        background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left',
                                    }}
                                >
                                    <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: dashboard.searchBg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                        <Link2 size={14} color={brand.primary} />
                                    </div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '13px', color: brand.primary }}>{t('sharing.generalAccess')}</div>
                                        <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: dashboard.sectionSubtitle }}>
                                            {linkTier === 'off' && t('sharing.restrictedDescription')}
                                            {linkTier === 'org' && t('sharing.anyoneAtWithLink', { org: shareLink?.restrictedToOrg?.name ?? t('sharing.yourOrganization') })}
                                            {linkTier === 'public' && t('sharing.anyoneWithLink')}
                                        </div>
                                    </div>
                                    {generalAccessOpen ? <ChevronDown size={14} color={dashboard.sectionSubtitle} /> : <ChevronRight size={14} color={dashboard.sectionSubtitle} />}
                                </button>

                                {generalAccessOpen && (
                                    <div style={{ marginTop: '14px', paddingLeft: '40px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                            <div style={{ flex: 1, minWidth: 0, opacity: linkBusy ? 0.6 : 1, pointerEvents: linkBusy ? 'none' : 'auto' }}>
                                                <CustomDropdown
                                                    value={linkTier}
                                                    onChange={handleLinkTierChange}
                                                    options={[
                                                        { value: 'off', label: t('sharing.restricted') },
                                                        ...(activeOrgId ? [{ value: 'org', label: t('sharing.anyoneAtOrg', { org: orgName }) }] : []),
                                                        { value: 'public', label: t('sharing.anyoneWithLink') },
                                                    ]}
                                                    buttonClassName={DROPDOWN_CLASS}
                                                    menuWidth={280}
                                                />
                                            </div>
                                            {linkTier !== 'off' && (
                                                <div style={{ width: '108px', flexShrink: 0, opacity: linkBusy ? 0.6 : 1, pointerEvents: linkBusy ? 'none' : 'auto' }}>
                                                    <CustomDropdown
                                                        value={shareLink?.permission ?? 'VIEW'}
                                                        onChange={handleLinkPermissionChange}
                                                        options={PERMISSION_OPTIONS}
                                                        buttonClassName={DROPDOWN_CLASS_COMPACT}
                                                        menuWidth={140}
                                                        menuAlign="end"
                                                    />
                                                </div>
                                            )}
                                        </div>

                                        {linkTier !== 'off' && (
                                            <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
                                                <input
                                                    readOnly
                                                    value={linkUrl}
                                                    onFocus={(e) => e.target.select()}
                                                    style={{
                                                        flex: 1, minWidth: 0, fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: dashboard.sectionSubtitle,
                                                        background: dashboard.searchBg, border: `1px solid ${brand.border}`, borderRadius: '10px', padding: '9px 12px',
                                                    }}
                                                />
                                                <button
                                                    onClick={handleCopyLink}
                                                    title={t('sharing.copyLink')}
                                                    style={{
                                                        display: 'flex', alignItems: 'center', gap: '6px', fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '12.5px',
                                                        color: copied ? feedback.success?.text ?? brand.accent : brand.primary, background: 'none',
                                                        border: `1px solid ${brand.border}`, borderRadius: '10px', padding: '0 12px', cursor: 'pointer', flexShrink: 0,
                                                    }}
                                                >
                                                    {copied ? <Check size={13} /> : <Copy size={13} />}
                                                    {copied ? t('sharing.copied') : t('sharing.copy')}
                                                </button>
                                            </div>
                                        )}

                                        {linkError && (
                                            <div style={{ marginTop: '10px', padding: '10px 14px', background: feedback.error.bgLight, borderRadius: '10px', fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: feedback.error.text, lineHeight: 1.5 }}>
                                                {linkError}
                                            </div>
                                        )}
                                    </div>
                                )}
                    </>
                )}
            </div>

            <ConfirmDialog
                visible={orgConfirmOpen}
                title={t('sharing.shareWithOrgTitle', { org: orgName })}
                message={t('sharing.shareWithOrgMessage', { org: orgName })}
                saving={orgSharing}
                onBackdropClick={() => !orgSharing && setOrgConfirmOpen(false)}
                actions={[
                    { label: t('common.cancel'), variant: 'secondary', onClick: () => setOrgConfirmOpen(false) },
                    { label: t('common.share'), variant: 'primary', onClick: handleShareWithOrg },
                ]}
            />

            <ConfirmDialog
                visible={!!removeTarget}
                variant="warning"
                title={t('sharing.removeAccessTitle', {
                    name: removeTarget?.user ? removeTarget.user.name : t('sharing.everyoneAt', { org: removeTarget?.org?.name }),
                })}
                message={t('sharing.removeAccessMessage')}
                saving={removing}
                onBackdropClick={() => !removing && setRemoveTarget(null)}
                actions={[
                    { label: t('common.cancel'), variant: 'secondary', onClick: () => setRemoveTarget(null) },
                    { label: t('common.remove'), variant: 'danger', onClick: handleRemove },
                ]}
            />
        </div>
    );
}
