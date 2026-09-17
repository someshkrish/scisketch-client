import { useEffect, useRef, useState } from 'react';
import { Search, UserPlus } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';
import { searchOrganizationMembers } from '@/services';
import { useI18n } from '@/features/i18n';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Same two-line pure function as WorkspacePickerCard.jsx / JoinRequestReviewPage.jsx --
// kept local rather than extracted, matching this codebase's existing convention.
function initialsOf(name) {
    const words = (name || '?').trim().split(/\s+/);
    return words.length > 1
        ? (words[0][0] + words[words.length - 1][0]).toUpperCase()
        : words[0].slice(0, 2).toUpperCase();
}

const PAGE_SIZE = 10;

/**
 * The share dialog's single "Add people" input -- see FILE_FOLDER_SHARING_DESIGN.md.
 * Debounced search-as-you-type against searchOrganizationMembers() (a MEMBER-level,
 * paginated, server-sanitized endpoint -- see OrganizationService.searchActiveMembers),
 * with infinite scroll for browsing without a search term. `excludeIds` lets the
 * caller hide people who already have a direct share on the resource being shared --
 * a client-side filter, no server support needed for that part.
 *
 * When `onSelectEmail` is provided, this doubles as the *external* invite path too --
 * one input instead of two (a prior version had a separate email field, which put
 * three input surfaces in front of the user before they'd shared with anyone). If the
 * typed text parses as an email and isn't already a member match, an "Invite {email}"
 * row appears at the bottom of the dropdown; picking it calls `onSelectEmail` instead
 * of `onSelect`. Whether that email is actually allowed (the org's allowExternalSharing
 * flag) is a server-side decision made at share time, not here -- the caller surfaces
 * that error, this component just offers the action.
 */
export default function OrgMemberPicker({ orgId, orgName, onSelect, onSelectEmail, excludeIds = [] }) {
    const { t } = useI18n();
    const [query, setQuery] = useState('');
    const [debouncedQuery, setDebouncedQuery] = useState('');
    const [results, setResults] = useState([]);
    const [page, setPage] = useState(0);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [open, setOpen] = useState(false);
    const containerRef = useRef(null);

    // Debounce -- matches SketchGrid.jsx's own search-bar convention (300ms) exactly,
    // rather than inventing a different cadence for this input.
    useEffect(() => {
        const handler = setTimeout(() => setDebouncedQuery(query), 300);
        return () => clearTimeout(handler);
    }, [query]);

    // Fresh search (page 0) whenever the debounced term changes.
    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError(null);
        searchOrganizationMembers(orgId, { q: debouncedQuery, page: 0, size: PAGE_SIZE })
            .then((data) => {
                if (cancelled) return;
                setResults(Array.isArray(data?.content) ? data.content : []);
                setPage(0);
                setHasMore(data?.last === false);
            })
            .catch((err) => { if (!cancelled) setError(err.message); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [orgId, debouncedQuery]);

    const loadMore = () => {
        if (loading || !hasMore) return;
        const nextPage = page + 1;
        setLoading(true);
        searchOrganizationMembers(orgId, { q: debouncedQuery, page: nextPage, size: PAGE_SIZE })
            .then((data) => {
                setResults((prev) => [...prev, ...(Array.isArray(data?.content) ? data.content : [])]);
                setPage(nextPage);
                setHasMore(data?.last === false);
            })
            .catch((err) => setError(err.message))
            .finally(() => setLoading(false));
    };

    useEffect(() => {
        function handleClickOutside(e) {
            if (containerRef.current && !containerRef.current.contains(e.target)) setOpen(false);
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const visibleResults = results.filter((m) => !excludeIds.includes(m.id));

    const trimmedQuery = query.trim();
    const showEmailInvite = onSelectEmail
        && EMAIL_RE.test(trimmedQuery)
        && !visibleResults.some((m) => m.email?.toLowerCase() === trimmedQuery.toLowerCase());

    return (
        <div ref={containerRef} style={{ position: 'relative' }}>
            <div style={{
                display: 'flex', alignItems: 'center', background: dashboard.searchBg,
                border: `1px solid ${brand.border}`, borderRadius: '10px', padding: '11px 14px',
            }}>
                <Search size={15} color="#7A8C82" style={{ flexShrink: 0, marginRight: '10px' }} />
                <input
                    value={query}
                    onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
                    onFocus={() => setOpen(true)}
                    placeholder={onSelectEmail ? t('sharing.addPeopleOrEmail') : t('sharing.addPeopleFrom', { org: orgName })}
                    style={{
                        flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'transparent',
                        fontFamily: 'Inter, sans-serif', fontSize: '14px', color: brand.primary,
                    }}
                />
            </div>

            {open && (
                <div
                    onScroll={(e) => {
                        const el = e.currentTarget;
                        if (el.scrollHeight - el.scrollTop - el.clientHeight < 40) loadMore();
                    }}
                    style={{
                        position: 'absolute', top: 'calc(100% + 6px)', left: 0, right: 0, maxHeight: '260px', overflowY: 'auto',
                        background: dashboard.menuBg, border: `1px solid ${dashboard.placeholderBorder}`, borderRadius: '12px',
                        boxShadow: '0 8px 24px rgba(24,29,26,0.12)', zIndex: 50,
                    }}
                >
                    {visibleResults.map((m) => (
                        <button
                            key={m.id}
                            onClick={() => { onSelect(m); setQuery(''); setOpen(false); }}
                            style={{
                                display: 'flex', alignItems: 'center', gap: '10px', width: '100%', padding: '10px 14px',
                                background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left',
                            }}
                            onMouseEnter={(e) => { e.currentTarget.style.background = dashboard.searchBg; }}
                            onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; }}
                        >
                            <div style={{
                                width: '26px', height: '26px', borderRadius: '50%', flexShrink: 0,
                                background: `linear-gradient(135deg, ${brand.accent}, ${brand.primary})`,
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                            }}>
                                <span style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '10px', color: '#fff' }}>
                                    {initialsOf(m.name)}
                                </span>
                            </div>
                            <div style={{ minWidth: 0 }}>
                                <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '13px', color: brand.primary }}>{m.name}</div>
                                <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '11px', color: '#7A8C82' }}>{m.email}</div>
                            </div>
                        </button>
                    ))}
                    {loading && (
                        <div style={{ padding: '12px 14px', textAlign: 'center', fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#7A8C82' }}>{t('common.loadingEllipsis')}</div>
                    )}
                    {error && (
                        <div style={{ padding: '12px 14px', textAlign: 'center', fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#991B1B' }}>{error}</div>
                    )}
                    {!loading && !error && visibleResults.length === 0 && !showEmailInvite && (
                        <div style={{ padding: '14px', textAlign: 'center', fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#7A8C82' }}>{t('sharing.noMatchingTeammates')}</div>
                    )}
                    {!loading && showEmailInvite && (
                        <button
                            onClick={() => { onSelectEmail(trimmedQuery); setQuery(''); setOpen(false); }}
                            style={{
                                display: 'flex', alignItems: 'center', gap: '10px', width: '100%', padding: '10px 14px',
                                background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left',
                                borderTop: visibleResults.length > 0 ? `1px solid ${dashboard.placeholderBorder}` : 'none',
                            }}
                            onMouseEnter={(e) => { e.currentTarget.style.background = dashboard.searchBg; }}
                            onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; }}
                        >
                            <div style={{
                                width: '26px', height: '26px', borderRadius: '50%', flexShrink: 0,
                                background: dashboard.searchBg, border: `1px solid ${brand.border}`,
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                            }}>
                                <UserPlus size={13} color={brand.primary} />
                            </div>
                            <div style={{ minWidth: 0 }}>
                                <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '13px', color: brand.primary }}>
                                    {t('sharing.invite', { email: trimmedQuery })}
                                </div>
                                <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '11px', color: '#7A8C82' }}>{t('sharing.outsideOrg', { org: orgName })}</div>
                            </div>
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
