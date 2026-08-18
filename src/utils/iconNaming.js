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

// Phase 11d -- inverse of slugifyPreview's one lossy transform
// (whitespace -> underscore), mirroring IconKeyCodec.unslugify on the
// server. Used only to turn a parsed filename segment into something
// readable in the name/variant inputs -- the admin can still edit it.
function unslugifyPreview(slug) {
    return slug.replace(/_/g, ' ');
}

const KNOWN_EXTENSIONS = /\.(svg|json)$/i;

/**
 * Best-effort parse of the old designer naming convention --
 * `{category}.{asset_name}.{type}.{component_or_variant}` where `type` is
 * `layer` or `final` -- into form-prefill values. Returns null on anything
 * that doesn't confidently match (unknown category, unrecognized type, too
 * few segments) rather than guessing: a malformed name must pre-fill
 * nothing and block nothing, never produce a wrong-but-plausible value the
 * admin might not notice to correct.
 *
 * Handles the source doc's defect 3 (index 2, the type, determines what
 * index 3 means -- a `final`-typed name's 4th segment is a variant, but a
 * `layer`-typed name's 4th segment is a component name, which has no form
 * field yet since 11f/11g's parts model doesn't exist -- so it's dropped
 * rather than misfiled into variant).
 *
 * Never infers subcategory: the naming convention has no subcategory
 * segment at all (the source doc's defect 2), so there is nothing to
 * recover it from -- the admin always picks it by hand.
 */
export function parseConventionalFilename(filename, taxonomy) {
    if (!filename || !taxonomy || taxonomy.length === 0) return null;

    const stem = filename.replace(KNOWN_EXTENSIONS, '');
    const parts = stem.split('.');
    if (parts.length < 3) return null;

    const [categorySlug, assetSegment, type, fourthSegment] = parts;

    if (!taxonomy.some(c => c.slug === categorySlug)) return null;
    if (type !== 'layer' && type !== 'final') return null;

    const name = unslugifyPreview(assetSegment).trim();
    if (!name) return null;

    const variant = (type === 'final' && fourthSegment) ? unslugifyPreview(fourthSegment).trim() : '';

    return { categorySlug, name, variant };
}
