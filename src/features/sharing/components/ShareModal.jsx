import { useEffect, useState } from 'react';
import { X, Building2, Link2, Copy, Check } from 'lucide-react';
import { brand, dashboard, feedback } from '@/theme/colors';
import { useOrganization, OrgMemberPicker } from '@/features/organization';
import {
    listShares, createShare, revokeShare, downgradeShare,
    getShareLink, createShareLink, revokeShareLink,
} from '@/services';

// Same two-line pure function used elsewhere in this codebase (WorkspacePickerCard.jsx,
// JoinRequestReviewPage.jsx, OrgMemberPicker.jsx) -- kept local rather than extracted.
function initialsOf(name) {
    const words = (name || '?').trim().split(/\s+/);
    return words.length > 1
        ? (words[0][0] + words[words.length - 1][0]).toUpperCase()
        : words[0].slice(0, 2).toUpperCase();
}

const PERMISSION_RANK = { VIEW: 0, EDIT: 1 };

/**
 * The share dialog for one folder or sketch -- see FILE_FOLDER_SHARING_DESIGN.md.
 * Two ways to add a person: OrgMemberPicker (in-org, searchable) or a plain email
 * field (external, exact-match, gated server-side by the org's allowExternalSharing
 * flag). Also has a "General access" section for the public/org share-link tier --
 * see SHARING_LINKS_DESIGN.md for the design this implements.
 */
export default function ShareModal({ resourceType, resourceId, resourceName, onClose }) {
    const { activeOrgId, activeOrg } = useOrganization();

    const [shares, setShares] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(null);

    const [permission, setPermission] = useState('VIEW');
    const [addError, setAddError] = useState(null);
    const [emailInput, setEmailInput] = useState('');
    const [emailSubmitting, setEmailSubmitting] = useState(false);
    const [orgSharing, setOrgSharing] = useState(false);

    const [shareLink, setShareLink] = useState(null);
    const [linkLoading, setLinkLoading] = useState(true);
    const [linkError, setLinkError] = useState(null);
    const [linkBusy, setLinkBusy] = useState(false);
    const [copied, setCopied] = useState(false);

    const load = () => {
        setLoading(true);
        setLoadError(null);
        listShares(resourceType, resourceId)
            .then(setShares)
            .catch((err) => setLoadError(err.message))
            .finally(() => setLoading(false));
    };

    const loadLink = () => {
        setLinkLoading(true);
        getShareLink(resourceType, resourceId)
            .then(setShareLink)
            .catch((err) => setLinkError(err.message))
            .finally(() => setLinkLoading(false));
    };

    useEffect(load, [resourceType, resourceId]);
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

    const userShares = shares.filter((s) => s.user);
    const orgShares = shares.filter((s) => s.org);
    const alreadySharedWithActiveOrg = orgShares.some((s) => s.org.id === activeOrgId);

    const handlePickMember = async (member) => {
        setAddError(null);
        try {
            await createShare(resourceType, resourceId, { userId: member.id, permission });
            load();
        } catch (err) {
            setAddError(err.message);
        }
    };

    const handleShareByEmail = async () => {
        const email = emailInput.trim();
        if (!email) return;
        setAddError(null);
        setEmailSubmitting(true);
        try {
            await createShare(resourceType, resourceId, { email, permission });
            setEmailInput('');
            load();
        } catch (err) {
            setAddError(err.message);
        } finally {
            setEmailSubmitting(false);
        }
    };

    const handleShareWithOrg = async () => {
        setAddError(null);
        setOrgSharing(true);
        try {
            await createShare(resourceType, resourceId, { orgId: activeOrgId, permission: 'VIEW' });
            load();
        } catch (err) {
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
            load();
        } catch (err) {
            setAddError(err.message);
        }
    };

    const handleRemove = async (share) => {
        const label = share.user ? share.user.name : `Everyone at ${share.org.name}`;
        if (!window.confirm(`Remove ${label}'s access? This will also remove access for anyone who got it through this share.`)) {
            return;
        }
        try {
            await revokeShare(resourceType, share.id, { cascade: true });
            load();
        } catch (err) {
            setAddError(err.message);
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
                    Share "{resourceName}"
                </div>

                {loading ? (
                    <div style={{ textAlign: 'center', padding: '32px 0', fontFamily: 'Inter, sans-serif', fontSize: '13px', color: dashboard.sectionSubtitle }}>Loading…</div>
                ) : loadError ? (
                    <div style={{ textAlign: 'center', padding: '32px 0', fontFamily: 'Inter, sans-serif', fontSize: '13px', color: feedback.error.text }}>{loadError}</div>
                ) : (
                    <>
                        <div style={{ marginBottom: '6px', fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '11px', letterSpacing: '0.04em', textTransform: 'uppercase', color: dashboard.sectionSubtitle }}>
                            Add people
                        </div>

                        <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                            <div style={{ flex: 1 }}>
                                <OrgMemberPicker
                                    orgId={activeOrgId}
                                    orgName={activeOrg?.name ?? 'your organization'}
                                    onSelect={handlePickMember}
                                    excludeIds={userShares.map((s) => s.user.id)}
                                />
                            </div>
                            <select
                                value={permission}
                                onChange={(e) => setPermission(e.target.value)}
                                style={{
                                    fontFamily: 'Inter, sans-serif', fontSize: '13px', fontWeight: 600, color: brand.primary,
                                    background: dashboard.searchBg, border: `1px solid ${brand.border}`, borderRadius: '10px',
                                    padding: '11px 10px', flexShrink: 0,
                                }}
                            >
                                <option value="VIEW">Can view</option>
                                <option value="EDIT">Can edit</option>
                            </select>
                        </div>

                        <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                            <input
                                value={emailInput}
                                onChange={(e) => setEmailInput(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter') handleShareByEmail(); }}
                                placeholder="Or enter an email to share outside your organization"
                                style={{
                                    flex: 1, minWidth: 0, fontFamily: 'Inter, sans-serif', fontSize: '13px', color: brand.primary,
                                    background: dashboard.searchBg, border: `1px solid ${brand.border}`, borderRadius: '10px', padding: '11px 14px',
                                }}
                            />
                            <button
                                onClick={handleShareByEmail}
                                disabled={emailSubmitting || !emailInput.trim()}
                                style={{
                                    fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '13px', color: '#fff',
                                    background: (emailSubmitting || !emailInput.trim()) ? '#A9B6AF' : brand.primary,
                                    border: 'none', borderRadius: '10px', padding: '0 16px', flexShrink: 0,
                                    cursor: (emailSubmitting || !emailInput.trim()) ? 'not-allowed' : 'pointer',
                                }}
                            >
                                {emailSubmitting ? 'Sending…' : 'Share'}
                            </button>
                        </div>

                        {addError && (
                            <div style={{ marginTop: '10px', padding: '10px 14px', background: feedback.error.bgLight, borderRadius: '10px', fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: feedback.error.text, lineHeight: 1.5 }}>
                                {addError}
                            </div>
                        )}

                        {!alreadySharedWithActiveOrg && activeOrgId && (
                            <button
                                onClick={handleShareWithOrg}
                                disabled={orgSharing}
                                style={{
                                    display: 'flex', alignItems: 'center', gap: '8px', width: '100%', marginTop: '12px',
                                    background: 'none', border: `1px dashed ${brand.border}`, borderRadius: '10px', padding: '10px 14px',
                                    fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '13px', color: brand.primary,
                                    cursor: orgSharing ? 'wait' : 'pointer',
                                }}
                            >
                                <Building2 size={14} />
                                {orgSharing ? 'Sharing…' : `Share with everyone at ${activeOrg?.name ?? 'your organization'}`}
                            </button>
                        )}

                        <div style={{ fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '11px', letterSpacing: '0.04em', textTransform: 'uppercase', color: dashboard.sectionSubtitle, marginTop: '24px', marginBottom: '10px' }}>
                            People with access
                        </div>

                        {shares.length === 0 ? (
                            <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: dashboard.sectionSubtitle, padding: '8px 0' }}>
                                Only you have access right now.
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
                                                {share.user ? share.user.name : `Everyone at ${share.org.name}`}
                                            </div>
                                            <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: dashboard.sectionSubtitle }}>
                                                {share.user ? share.user.email : 'Organization'}
                                            </div>
                                        </div>
                                        <select
                                            value={share.permission}
                                            onChange={(e) => handleChangePermission(share, e.target.value)}
                                            style={{
                                                fontFamily: 'Inter, sans-serif', fontSize: '12px', fontWeight: 600, color: brand.primary,
                                                background: dashboard.searchBg, border: 'none', borderRadius: '8px', padding: '6px 8px', flexShrink: 0,
                                            }}
                                        >
                                            <option value="VIEW">Can view</option>
                                            <option value="EDIT">Can edit</option>
                                        </select>
                                        <button
                                            onClick={() => handleRemove(share)}
                                            title="Remove access"
                                            style={{ width: '24px', height: '24px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'none', border: 'none', cursor: 'pointer', flexShrink: 0 }}
                                        >
                                            <X size={13} color={dashboard.sectionSubtitle} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div style={{ fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '11px', letterSpacing: '0.04em', textTransform: 'uppercase', color: dashboard.sectionSubtitle, marginTop: '24px', marginBottom: '10px' }}>
                            General access
                        </div>

                        {linkLoading ? (
                            <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: dashboard.sectionSubtitle, padding: '8px 0' }}>Loading…</div>
                        ) : (
                            <>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                    <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: dashboard.searchBg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                        <Link2 size={14} color={brand.primary} />
                                    </div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <select
                                            value={linkTier}
                                            disabled={linkBusy}
                                            onChange={(e) => handleLinkTierChange(e.target.value)}
                                            style={{
                                                fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '13px', color: brand.primary,
                                                background: 'none', border: 'none', padding: 0, cursor: linkBusy ? 'wait' : 'pointer',
                                            }}
                                        >
                                            <option value="off">Restricted</option>
                                            {activeOrgId && <option value="org">Anyone at {activeOrg?.name ?? 'your organization'}</option>}
                                            <option value="public">Anyone with the link</option>
                                        </select>
                                        <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: dashboard.sectionSubtitle }}>
                                            {linkTier === 'off' && 'Only people with access can open this'}
                                            {linkTier === 'org' && `Any active member of ${shareLink?.restrictedToOrg?.name ?? 'your organization'} with the link`}
                                            {linkTier === 'public' && 'Anyone on the internet with the link'}
                                        </div>
                                    </div>
                                    {linkTier !== 'off' && (
                                        <select
                                            value={shareLink?.permission ?? 'VIEW'}
                                            disabled={linkBusy}
                                            onChange={(e) => handleLinkPermissionChange(e.target.value)}
                                            style={{
                                                fontFamily: 'Inter, sans-serif', fontSize: '12px', fontWeight: 600, color: brand.primary,
                                                background: dashboard.searchBg, border: 'none', borderRadius: '8px', padding: '6px 8px', flexShrink: 0,
                                            }}
                                        >
                                            <option value="VIEW">Can view</option>
                                            <option value="EDIT">Can edit</option>
                                        </select>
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
                                            title="Copy link"
                                            style={{
                                                display: 'flex', alignItems: 'center', gap: '6px', fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '12.5px',
                                                color: copied ? feedback.success?.text ?? brand.accent : brand.primary, background: 'none',
                                                border: `1px solid ${brand.border}`, borderRadius: '10px', padding: '0 12px', cursor: 'pointer', flexShrink: 0,
                                            }}
                                        >
                                            {copied ? <Check size={13} /> : <Copy size={13} />}
                                            {copied ? 'Copied' : 'Copy'}
                                        </button>
                                    </div>
                                )}

                                {linkError && (
                                    <div style={{ marginTop: '10px', padding: '10px 14px', background: feedback.error.bgLight, borderRadius: '10px', fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: feedback.error.text, lineHeight: 1.5 }}>
                                        {linkError}
                                    </div>
                                )}
                            </>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
