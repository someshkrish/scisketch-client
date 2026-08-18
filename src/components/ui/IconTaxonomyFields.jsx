import { useState } from 'react';
import { X } from 'lucide-react';
import { dashboard, brand } from '@/theme/colors';
import { computeCanonicalName } from '@/utils/iconNaming';

// Phase 11c -- the full icon-publishing field set (category, subcategory,
// variant, secondary tags, computed canonical name), shared between
// AdminIconsPage's upload/rename forms and PublishIconModal (editor
// publish path) so both surfaces genuinely share one implementation
// rather than two hand-kept-in-sync copies -- the direct fix for "a fix
// to one is not a fix to the other" (Phase 11c spec).
export default function IconTaxonomyFields({
    taxonomy,
    name,
    categorySlug,
    onCategoryChange,
    subcategorySlug,
    onSubcategoryChange,
    variant,
    onVariantChange,
    tags,
    onTagsChange,
}) {
    const selectedCategory = taxonomy.find(c => c.slug === categorySlug);
    const [tagCategorySlug, setTagCategorySlug] = useState('');
    const [tagSubcategorySlug, setTagSubcategorySlug] = useState('');
    const tagCategory = taxonomy.find(c => c.slug === tagCategorySlug);

    const nameOf = (catSlug, subSlug) => {
        const cat = taxonomy.find(c => c.slug === catSlug);
        if (!cat) return subSlug ? `${catSlug} / ${subSlug}` : catSlug;
        const sub = cat.subcategories.find(s => s.slug === subSlug);
        return sub ? `${cat.name} / ${sub.name}` : cat.name;
    };

    const addTag = () => {
        if (!tagCategorySlug) return;
        const already = tags.some(t => t.category === tagCategorySlug && t.subcategory === (tagSubcategorySlug || null));
        if (!already) {
            onTagsChange([...tags, { category: tagCategorySlug, subcategory: tagSubcategorySlug || null }]);
        }
        setTagCategorySlug('');
        setTagSubcategorySlug('');
    };

    const removeTag = (index) => {
        onTagsChange(tags.filter((_, i) => i !== index));
    };

    const canonicalName = computeCanonicalName(categorySlug, name, variant);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <select
                id="icon-category-select"
                value={categorySlug}
                onChange={e => onCategoryChange(e.target.value)}
                style={inputStyle}
            >
                <option value="">Category…</option>
                {taxonomy.map(c => (
                    <option key={c.slug} value={c.slug}>{c.name}</option>
                ))}
            </select>
            <select
                id="icon-subcategory-select"
                value={subcategorySlug}
                onChange={e => onSubcategoryChange(e.target.value)}
                disabled={!selectedCategory}
                style={{ ...inputStyle, opacity: selectedCategory ? 1 : 0.6 }}
            >
                <option value="">Subcategory…</option>
                {(selectedCategory?.subcategories ?? []).map(s => (
                    <option key={s.slug} value={s.slug}>{s.name}</option>
                ))}
            </select>
            <input
                id="icon-variant-input"
                type="text"
                placeholder="Variant (optional — e.g. outline)"
                value={variant}
                onChange={e => onVariantChange(e.target.value)}
                style={inputStyle}
            />

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <span style={{ fontSize: '11px', color: dashboard.placeholderText, fontWeight: 600 }}>
                    Secondary tags (optional)
                </span>
                {tags.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {tags.map((tag, i) => (
                            <span key={`${tag.category}:${tag.subcategory ?? ''}`} style={tagChipStyle}>
                                {nameOf(tag.category, tag.subcategory)}
                                <button
                                    type="button"
                                    onClick={() => removeTag(i)}
                                    style={tagRemoveBtnStyle}
                                    title="Remove tag"
                                >
                                    <X size={11} />
                                </button>
                            </span>
                        ))}
                    </div>
                )}
                <div style={{ display: 'flex', gap: '6px' }}>
                    <select
                        id="icon-tag-category-select"
                        value={tagCategorySlug}
                        onChange={e => { setTagCategorySlug(e.target.value); setTagSubcategorySlug(''); }}
                        style={{ ...inputStyle, flex: 1 }}
                    >
                        <option value="">Add tag category…</option>
                        {taxonomy.map(c => (
                            <option key={c.slug} value={c.slug}>{c.name}</option>
                        ))}
                    </select>
                    <select
                        id="icon-tag-subcategory-select"
                        value={tagSubcategorySlug}
                        onChange={e => setTagSubcategorySlug(e.target.value)}
                        disabled={!tagCategory}
                        style={{ ...inputStyle, flex: 1, opacity: tagCategory ? 1 : 0.6 }}
                    >
                        <option value="">Subcategory…</option>
                        {(tagCategory?.subcategories ?? []).map(s => (
                            <option key={s.slug} value={s.slug}>{s.name}</option>
                        ))}
                    </select>
                    <button
                        id="icon-tag-add-btn"
                        type="button"
                        onClick={addTag}
                        disabled={!tagCategorySlug}
                        style={{ ...addTagBtnStyle, opacity: tagCategorySlug ? 1 : 0.6 }}
                    >
                        Add
                    </button>
                </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <span style={{ fontSize: '11px', color: dashboard.placeholderText, fontWeight: 600 }}>
                    Canonical name
                </span>
                <span id="icon-canonical-name-preview" style={canonicalNamePreviewStyle}>
                    {canonicalName || '—'}
                </span>
            </div>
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

const tagChipStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    fontSize: '11px',
    color: brand.accent,
    background: 'rgba(47,143,106,0.12)',
    padding: '3px 4px 3px 8px',
    borderRadius: '999px',
    whiteSpace: 'nowrap',
};

const tagRemoveBtnStyle = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '16px',
    height: '16px',
    border: 'none',
    borderRadius: '50%',
    background: 'transparent',
    color: brand.accent,
    cursor: 'pointer',
    padding: 0,
};

const addTagBtnStyle = {
    padding: '9px 12px',
    border: 'none',
    borderRadius: '8px',
    background: brand.primary,
    color: '#FFFFFF',
    cursor: 'pointer',
    fontSize: '12px',
    fontFamily: 'Inter, sans-serif',
    fontWeight: 600,
    whiteSpace: 'nowrap',
};

const canonicalNamePreviewStyle = {
    fontSize: '12px',
    fontFamily: 'monospace',
    color: dashboard.sectionTitle,
    background: dashboard.placeholderBg,
    padding: '7px 10px',
    borderRadius: '6px',
    border: `1px solid ${dashboard.placeholderBorder}`,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
};
