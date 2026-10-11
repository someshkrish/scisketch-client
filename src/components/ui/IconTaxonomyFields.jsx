import { useState } from 'react';
import { X } from 'lucide-react';
import { dashboard, brand } from '@/theme/colors';
import { computeCanonicalName } from '@/utils/iconNaming';
import { useI18n } from '@/features/i18n';
import CustomDropdown from './CustomDropdown';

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
    const { t } = useI18n();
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
        const already = tags.some(tag => tag.category === tagCategorySlug && tag.subcategory === (tagSubcategorySlug || null));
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
            <div id="icon-category-select">
                <CustomDropdown
                    options={taxonomy.map(c => ({ value: c.slug, label: c.name }))}
                    value={categorySlug}
                    onChange={onCategoryChange}
                    placeholder={t('admin.iconFields.categoryPlaceholder')}
                    buttonClassName={dropdownButtonClass}
                />
            </div>
            <div id="icon-subcategory-select">
                <CustomDropdown
                    options={(selectedCategory?.subcategories ?? []).map(sub => ({ value: sub.slug, label: sub.name }))}
                    value={subcategorySlug}
                    onChange={onSubcategoryChange}
                    placeholder={t('admin.iconFields.subcategoryPlaceholder')}
                    disabled={!selectedCategory}
                    buttonClassName={dropdownButtonClass}
                />
            </div>
            <input
                id="icon-variant-input"
                type="text"
                placeholder={t('admin.iconFields.variantPlaceholder')}
                value={variant}
                onChange={e => onVariantChange(e.target.value)}
                style={inputStyle}
            />

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <span style={{ fontSize: '11px', color: dashboard.placeholderText, fontWeight: 600 }}>
                    {t('admin.iconFields.secondaryTags')}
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
                                    title={t('admin.iconFields.removeTag')}
                                >
                                    <X size={11} />
                                </button>
                            </span>
                        ))}
                    </div>
                )}
                <div style={{ display: 'flex', gap: '6px' }}>
                    <div id="icon-tag-category-select" style={{ flex: 1, minWidth: 0 }}>
                        <CustomDropdown
                            options={taxonomy.map(c => ({ value: c.slug, label: c.name }))}
                            value={tagCategorySlug}
                            onChange={slug => { setTagCategorySlug(slug); setTagSubcategorySlug(''); }}
                            placeholder={t('admin.iconFields.addTagCategory')}
                            direction="up"
                            buttonClassName={dropdownButtonClass}
                        />
                    </div>
                    <div id="icon-tag-subcategory-select" style={{ flex: 1, minWidth: 0 }}>
                        <CustomDropdown
                            options={(tagCategory?.subcategories ?? []).map(sub => ({ value: sub.slug, label: sub.name }))}
                            value={tagSubcategorySlug}
                            onChange={setTagSubcategorySlug}
                            placeholder={t('admin.iconFields.subcategoryPlaceholder')}
                            disabled={!tagCategory}
                            direction="up"
                            buttonClassName={dropdownButtonClass}
                        />
                    </div>
                    <button
                        id="icon-tag-add-btn"
                        type="button"
                        onClick={addTag}
                        disabled={!tagCategorySlug}
                        style={{ ...addTagBtnStyle, opacity: tagCategorySlug ? 1 : 0.6 }}
                    >
                        {t('admin.iconFields.add')}
                    </button>
                </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <span style={{ fontSize: '11px', color: dashboard.placeholderText, fontWeight: 600 }}>
                    {t('admin.iconFields.canonicalName')}
                </span>
                <span id="icon-canonical-name-preview" style={canonicalNamePreviewStyle}>
                    {canonicalName || '—'}
                </span>
            </div>
        </div>
    );
}

const dropdownButtonClass = "!w-full !border-[#D1D5D0] !rounded-lg !px-3 !py-[9px] !text-[13px] !bg-white";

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
