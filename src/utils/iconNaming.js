// Phase 11c -- client-side mirror of IconKeyCodec.slugify/buildCanonicalName
// (server), used only to preview the canonical name in the publish/rename
// forms before submitting. Non-authoritative: the server independently
// re-derives and stores the real value; this exists purely so the admin
// isn't guessing at what they're about to publish.
export function slugifyPreview(raw) {
    if (!raw) return '';
    const cleaned = raw.trim().replace(/\s+/g, '_').replace(/[^A-Za-z0-9_-]/g, '');
    return cleaned.slice(0, 80);
}

export function computeCanonicalName(categorySlug, name, variant) {
    const assetSlug = slugifyPreview(name);
    if (!categorySlug || !assetSlug) return '';
    const base = `${categorySlug}.${assetSlug}.final`;
    const variantSlug = slugifyPreview(variant);
    return variantSlug ? `${base}.${variantSlug}` : base;
}
