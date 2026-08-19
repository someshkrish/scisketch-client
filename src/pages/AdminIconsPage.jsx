import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { UploadCloud, Image as ImageIcon, ShieldCheck, PenTool, Pencil, Trash2 } from 'lucide-react';
import { dashboard, brand } from '@/theme/colors';
import { SideNavBar } from '@/features/dashboard';
import { ConfirmDialog, IconTaxonomyFields } from '@/components/ui';
import { listPublishedIcons, publishIcon, renameIcon, deleteIcon, fetchIconTaxonomy } from '@/services';
import { parseConventionalFilename } from '@/utils/iconNaming';

const SIDEBAR_WIDTH = '232px';
const SIDEBAR_LEFT = '16px';
const TOPBAR_HEIGHT = '64px';

function formatSize(mb) {
    if (mb < 1) return `${(mb * 1024).toFixed(1)} KB`;
    return `${mb.toFixed(1)} MB`;
}

// Strips the extension for a reasonable starting point in the name field —
// the admin can still edit it before publishing.
function baseNameOf(filename) {
    const dot = filename.lastIndexOf('.');
    return dot > 0 ? filename.slice(0, dot) : filename;
}

export default function AdminIconsPage() {
    const navigate = useNavigate();
    const [icons, setIcons] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState(null);
    const [pendingFile, setPendingFile] = useState(null);
    const [pendingName, setPendingName] = useState('');
    const [pendingCategorySlug, setPendingCategorySlug] = useState('');
    const [pendingSubcategorySlug, setPendingSubcategorySlug] = useState('');
    const [pendingVariant, setPendingVariant] = useState('');
    const [pendingTags, setPendingTags] = useState([]);
    const fileInputRef = useRef(null);

    // Phase 11a -- backend-served taxonomy (14 categories, each with its own
    // subcategories), replacing the free-text category field from 3f.
    // Phase 11c -- the full field set (subcategory, variant, secondary
    // tags, computed canonical name) via the shared IconTaxonomyFields.
    const [taxonomy, setTaxonomy] = useState([]);
    useEffect(() => {
        fetchIconTaxonomy().then(setTaxonomy).catch(err => console.error('Failed to load icon taxonomy', err));
    }, []);

    // Phase 3g -- rename/recategorise. Phase 11c -- full field set, same
    // shared component as the publish form.
    const [renamingIcon, setRenamingIcon] = useState(null);
    const [renameName, setRenameName] = useState('');
    const [renameCategorySlug, setRenameCategorySlug] = useState('');
    const [renameSubcategorySlug, setRenameSubcategorySlug] = useState('');
    const [renameVariant, setRenameVariant] = useState('');
    const [renameTags, setRenameTags] = useState([]);
    const [renaming, setRenaming] = useState(false);
    const [renameError, setRenameError] = useState(null);

    // Phase 3g -- unpublish
    const [deletingIcon, setDeletingIcon] = useState(null);
    const [deleting, setDeleting] = useState(false);

    const loadIcons = async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await listPublishedIcons();
            setIcons(data);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadIcons();
    }, []);

    // Phase 11d -- if the file's name follows the old designer convention
    // (category.asset.type[.variant]), best-effort pre-fill from it. Parse
    // to pre-fill only, never to store: a malformed or unrecognized name
    // just falls back to the plain filename-as-name behavior below, same
    // as before 11d -- nothing blocks, nothing is inferred silently into a
    // hidden field.
    const handleFileChosen = (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setUploadError(null);
        setPendingFile(file);

        const parsed = parseConventionalFilename(file.name, taxonomy);
        setPendingName(parsed ? parsed.name : baseNameOf(file.name));
        setPendingCategorySlug(parsed ? parsed.categorySlug : '');
        setPendingSubcategorySlug('');
        setPendingVariant(parsed ? parsed.variant : '');
        setPendingTags([]);
    };

    const cancelPending = () => {
        setPendingFile(null);
        setPendingName('');
        setPendingCategorySlug('');
        setPendingSubcategorySlug('');
        setPendingVariant('');
        setPendingTags([]);
    };

    const submitPending = async () => {
        if (!pendingFile || !pendingName.trim() || !pendingCategorySlug) return;
        setUploading(true);
        setUploadError(null);
        try {
            await publishIcon(pendingFile, pendingName.trim(), pendingCategorySlug,
                pendingSubcategorySlug, pendingVariant.trim(), pendingTags);
            cancelPending();
            await loadIcons();
        } catch (err) {
            setUploadError(err.message);
        } finally {
            setUploading(false);
        }
    };

    const openRename = (icon) => {
        setRenamingIcon(icon);
        setRenameName(icon.name);
        setRenameCategorySlug(icon.category || '');
        setRenameSubcategorySlug(icon.subcategory || '');
        setRenameVariant(icon.variant || '');
        setRenameTags(icon.tags || []);
        setRenameError(null);
    };

    const submitRename = async () => {
        if (!renamingIcon || !renameName.trim() || !renameCategorySlug) return;
        setRenaming(true);
        setRenameError(null);
        try {
            await renameIcon(renamingIcon.fileId, renameName.trim(), renameCategorySlug,
                renameSubcategorySlug, renameVariant.trim(), renameTags);
            setRenamingIcon(null);
            await loadIcons();
        } catch (err) {
            setRenameError(err.message);
        } finally {
            setRenaming(false);
        }
    };

    const submitDelete = async () => {
        if (!deletingIcon) return;
        setDeleting(true);
        try {
            await deleteIcon(deletingIcon.fileId);
            setDeletingIcon(null);
            await loadIcons();
        } catch (err) {
            setError(err.message);
            setDeletingIcon(null);
        } finally {
            setDeleting(false);
        }
    };

    return (
        <div style={{
            height: '100vh',
            overflow: 'hidden',
            background: dashboard.pageBg,
            fontFamily: 'Inter, sans-serif',
        }}>
            <SideNavBar />

            <main style={{
                marginLeft: `calc(${SIDEBAR_LEFT} + ${SIDEBAR_WIDTH} + 24px)`,
                paddingTop: `calc(${TOPBAR_HEIGHT} + 32px)`,
                paddingRight: '32px',
                paddingBottom: '48px',
                height: '100vh',
                boxSizing: 'border-box',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
            }}>
                <div style={{ width: '100%', maxWidth: '720px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                        <ShieldCheck size={20} color={dashboard.sectionTitle} strokeWidth={1.75} />
                        <h2 style={{
                            margin: 0,
                            fontFamily: 'Manrope, sans-serif',
                            fontWeight: 700,
                            fontSize: '18px',
                            color: dashboard.sectionTitle,
                            letterSpacing: '-0.01em',
                        }}>
                            Published Icons
                        </h2>
                        <button
                            id="admin-create-icon-btn"
                            onClick={() => navigate('/dashboard/admin/icons/new')}
                            style={{
                                marginLeft: 'auto',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                padding: '7px 14px',
                                border: `1px solid ${dashboard.placeholderBorder}`,
                                borderRadius: '8px',
                                background: '#FFFFFF',
                                color: brand.primary,
                                cursor: 'pointer',
                                fontSize: '12px',
                                fontFamily: 'Inter, sans-serif',
                                fontWeight: 600,
                            }}
                        >
                            <PenTool size={13} />
                            Create new
                        </button>
                    </div>
                    <p style={{
                        margin: '4px 0 24px',
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '13px',
                        color: dashboard.sectionSubtitle,
                    }}>
                        Icons uploaded here are marked "published by SciSketch" and are visible to every user.
                    </p>

                    {/* Upload control */}
                    <div style={{
                        background: '#FFFFFF',
                        border: `1px dashed ${dashboard.placeholderBorder}`,
                        borderRadius: '16px',
                        padding: '28px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '10px',
                        marginBottom: '28px',
                    }}>
                        {!pendingFile ? (
                            <>
                                <UploadCloud size={26} color={brand.accent} strokeWidth={1.5} />
                                <button
                                    id="admin-upload-icon-btn"
                                    onClick={() => fileInputRef.current?.click()}
                                    style={{
                                        padding: '9px 18px',
                                        border: 'none',
                                        borderRadius: '8px',
                                        background: brand.primary,
                                        color: '#FFFFFF',
                                        cursor: 'pointer',
                                        fontSize: '13px',
                                        fontFamily: 'Inter, sans-serif',
                                        fontWeight: 600,
                                    }}
                                >
                                    Upload icon
                                </button>
                            </>
                        ) : (
                            <div style={{ width: '100%', maxWidth: '360px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                <span style={{ fontSize: '12px', color: dashboard.placeholderText, textAlign: 'center' }}>
                                    {pendingFile.name}
                                </span>
                                <input
                                    id="admin-icon-name-input"
                                    type="text"
                                    placeholder="Display name"
                                    value={pendingName}
                                    onChange={e => setPendingName(e.target.value)}
                                    style={inputStyle}
                                />
                                <IconTaxonomyFields
                                    taxonomy={taxonomy}
                                    name={pendingName}
                                    categorySlug={pendingCategorySlug}
                                    onCategoryChange={slug => { setPendingCategorySlug(slug); setPendingSubcategorySlug(''); }}
                                    subcategorySlug={pendingSubcategorySlug}
                                    onSubcategoryChange={setPendingSubcategorySlug}
                                    variant={pendingVariant}
                                    onVariantChange={setPendingVariant}
                                    tags={pendingTags}
                                    onTagsChange={setPendingTags}
                                />
                                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                                    <button
                                        onClick={cancelPending}
                                        disabled={uploading}
                                        style={{ ...secondaryBtnStyle, opacity: uploading ? 0.6 : 1 }}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        id="admin-publish-icon-btn"
                                        onClick={submitPending}
                                        disabled={uploading || !pendingName.trim() || !pendingCategorySlug}
                                        style={{
                                            ...primaryBtnStyle,
                                            opacity: (uploading || !pendingName.trim() || !pendingCategorySlug) ? 0.6 : 1,
                                        }}
                                    >
                                        {uploading ? 'Publishing…' : 'Publish'}
                                    </button>
                                </div>
                            </div>
                        )}
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".svg,image/svg+xml,application/json"
                            onChange={handleFileChosen}
                            style={{ display: 'none' }}
                        />
                        {uploadError && (
                            <span style={{ fontSize: '12px', color: dashboard.menuDanger }}>
                                {uploadError}
                            </span>
                        )}
                    </div>

                    {/* Listing */}
                    {error && (
                        <div style={{
                            padding: '20px 24px',
                            borderRadius: '8px',
                            background: '#FEF2F2',
                            color: dashboard.menuDanger,
                            fontSize: '13px',
                        }}>
                            Could not load published icons — {error}
                        </div>
                    )}

                    {!error && !loading && icons.length === 0 && (
                        <div style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '12px',
                            padding: '48px 24px',
                            background: dashboard.placeholderBg,
                            borderRadius: '12px',
                            border: `1px solid ${dashboard.placeholderBorder}`,
                        }}>
                            <ImageIcon size={32} color={dashboard.emptyIcon} strokeWidth={1.5} />
                            <p style={{
                                margin: 0,
                                fontSize: '13px',
                                color: dashboard.placeholderText,
                                textAlign: 'center',
                            }}>
                                No icons published yet.
                            </p>
                        </div>
                    )}

                    {!error && icons.length > 0 && (
                        <div style={{
                            background: '#FFFFFF',
                            border: `1px solid ${dashboard.placeholderBorder}`,
                            borderRadius: '16px',
                            overflow: 'hidden',
                        }}>
                            {icons.map(icon => (
                                <div key={icon.fileId} style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '14px',
                                    padding: '14px 20px',
                                    borderBottom: `1px solid ${dashboard.placeholderBorder}`,
                                }}>
                                    <ImageIcon size={16} color={brand.accent} strokeWidth={1.75} />
                                    <span style={{
                                        flex: 1,
                                        fontSize: '13px',
                                        color: dashboard.sectionTitle,
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap',
                                    }}>
                                        {icon.name}
                                    </span>
                                    {icon.category && (
                                        <span style={{
                                            fontSize: '11px',
                                            color: brand.accent,
                                            background: 'rgba(47,143,106,0.12)',
                                            padding: '3px 8px',
                                            borderRadius: '999px',
                                            whiteSpace: 'nowrap',
                                        }}>
                                            {icon.category}
                                        </span>
                                    )}
                                    {(icon.tags || []).map((tag, i) => (
                                        <span key={`${tag.category}:${tag.subcategory ?? ''}:${i}`} style={{
                                            fontSize: '11px',
                                            color: dashboard.placeholderText,
                                            background: dashboard.placeholderBg,
                                            border: `1px solid ${dashboard.placeholderBorder}`,
                                            padding: '3px 8px',
                                            borderRadius: '999px',
                                            whiteSpace: 'nowrap',
                                        }}>
                                            {tag.subcategory ? `${tag.category} / ${tag.subcategory}` : tag.category}
                                        </span>
                                    ))}
                                    {(icon.parts || []).length > 0 && (
                                        <span title={icon.parts.map(p => p.name).join(', ')} style={{
                                            fontSize: '11px',
                                            color: brand.primary,
                                            background: 'rgba(30,61,47,0.08)',
                                            padding: '3px 8px',
                                            borderRadius: '999px',
                                            whiteSpace: 'nowrap',
                                        }}>
                                            {icon.parts.length} {icon.parts.length === 1 ? 'part' : 'parts'}
                                        </span>
                                    )}
                                    <span style={{ fontSize: '12px', color: dashboard.placeholderText }}>
                                        {formatSize(icon.sizeMb)}
                                    </span>
                                    <button
                                        title="Edit in admin editor"
                                        onClick={() => navigate(`/dashboard/admin/icons/new?edit=${icon.fileId}`)}
                                        style={rowIconBtnStyle}
                                    >
                                        <PenTool size={13} />
                                    </button>
                                    <button
                                        title="Rename / recategorise"
                                        onClick={() => openRename(icon)}
                                        style={rowIconBtnStyle}
                                    >
                                        <Pencil size={13} />
                                    </button>
                                    <button
                                        title="Unpublish"
                                        onClick={() => setDeletingIcon(icon)}
                                        style={{ ...rowIconBtnStyle, color: dashboard.menuDanger }}
                                    >
                                        <Trash2 size={13} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </main>

            {/* Rename modal */}
            {renamingIcon && createPortal(
                <div style={{
                    position: 'fixed', inset: 0, background: 'rgba(7, 20, 14, 0.55)',
                    backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center',
                    justifyContent: 'center', zIndex: 10000,
                }} onClick={() => setRenamingIcon(null)}>
                    <div style={{
                        background: '#FFFFFF', borderRadius: '16px', width: '380px',
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                        padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px',
                    }} onClick={e => e.stopPropagation()}>
                        <h3 style={{ margin: 0, fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '16px', color: brand.primary }}>
                            Rename icon
                        </h3>
                        <input
                            id="rename-icon-name-input"
                            type="text"
                            autoFocus
                            value={renameName}
                            onChange={e => setRenameName(e.target.value)}
                            style={inputStyle}
                        />
                        <IconTaxonomyFields
                            taxonomy={taxonomy}
                            name={renameName}
                            categorySlug={renameCategorySlug}
                            onCategoryChange={slug => { setRenameCategorySlug(slug); setRenameSubcategorySlug(''); }}
                            subcategorySlug={renameSubcategorySlug}
                            onSubcategoryChange={setRenameSubcategorySlug}
                            variant={renameVariant}
                            onVariantChange={setRenameVariant}
                            tags={renameTags}
                            onTagsChange={setRenameTags}
                        />
                        {renameError && <span style={{ fontSize: '12px', color: dashboard.menuDanger }}>{renameError}</span>}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                            <button onClick={() => setRenamingIcon(null)} disabled={renaming} style={{ ...secondaryBtnStyle, opacity: renaming ? 0.6 : 1 }}>
                                Cancel
                            </button>
                            <button
                                id="rename-icon-confirm-btn"
                                onClick={submitRename}
                                disabled={renaming || !renameName.trim() || !renameCategorySlug}
                                style={{ ...primaryBtnStyle, opacity: (renaming || !renameName.trim() || !renameCategorySlug) ? 0.6 : 1 }}
                            >
                                {renaming ? 'Saving…' : 'Save'}
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* Unpublish confirmation */}
            <ConfirmDialog
                visible={!!deletingIcon}
                title="Unpublish icon"
                message={`"${deletingIcon?.name}" will be removed from the published library and no longer retrievable by any user. This can't be undone.`}
                variant="warning"
                actions={[
                    { label: 'Cancel', onClick: () => setDeletingIcon(null), variant: 'secondary' },
                    { label: deleting ? 'Unpublishing…' : 'Unpublish', onClick: submitDelete, variant: 'danger' },
                ]}
                onBackdropClick={() => setDeletingIcon(null)}
            />
        </div>
    );
}

const inputStyle = {
    width: '100%',
    padding: '9px 12px',
    fontSize: '13px',
    fontFamily: 'Inter, sans-serif',
    color: '#1E293B',
    border: '1px solid #D1D5D0',
    borderRadius: '8px',
    outline: 'none',
    background: '#FFFFFF',
    boxSizing: 'border-box',
};

const primaryBtnStyle = {
    padding: '8px 16px',
    border: 'none',
    borderRadius: '8px',
    background: brand.primary,
    color: '#FFFFFF',
    cursor: 'pointer',
    fontSize: '13px',
    fontFamily: 'Inter, sans-serif',
    fontWeight: 600,
};

const rowIconBtnStyle = {
    width: '26px',
    height: '26px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: 'none',
    borderRadius: '6px',
    background: 'transparent',
    color: '#64748B',
    cursor: 'pointer',
    flexShrink: 0,
};

const secondaryBtnStyle = {
    padding: '8px 16px',
    border: '1px solid #D1D5D0',
    borderRadius: '8px',
    background: '#FFFFFF',
    color: brand.primary,
    cursor: 'pointer',
    fontSize: '13px',
    fontFamily: 'Inter, sans-serif',
    fontWeight: 500,
};
