/**
 * adminApi.js
 * Client-side wrapper for the admin icon-publishing API (Phase 3b).
 */

const BASE = '/api/admin/v1/icons';

export async function listPublishedIcons() {
    const res = await fetch(BASE);
    if (!res.ok) {
        throw new Error(`Failed to load published icons (${res.status})`);
    }
    return res.json();
}

// Phase 11c -- subcategory/variant/tags are optional. Each tag is
// {category, subcategory} (subcategory may be null); sent as repeated
// `tags` form fields shaped "category" or "category:subcategory" -- this
// is a multipart request, so a JSON body isn't an option.
export async function publishIcon(file, name, category, subcategory, variant, tags) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('name', name);
    formData.append('category', category);
    if (subcategory) formData.append('subcategory', subcategory);
    if (variant) formData.append('variant', variant);
    (tags || []).forEach(tag => {
        formData.append('tags', tag.subcategory ? `${tag.category}:${tag.subcategory}` : tag.category);
    });
    const res = await fetch(BASE, {
        method: 'POST',
        body: formData,
    });
    if (!res.ok) {
        throw new Error(`Failed to publish icon (${res.status})`);
    }
    return res.json();
}

// Phase 3g -- replaces a published icon's bytes in place (same fileId).
export async function replaceIcon(fileId, file) {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${BASE}/${fileId}`, {
        method: 'PUT',
        body: formData,
    });
    if (!res.ok) {
        throw new Error(`Failed to republish icon (${res.status})`);
    }
    return res.json();
}

// Phase 3g -- renames/recategorises a published icon.
// Phase 11c -- full field set; `tags` fully replaces the icon's existing
// secondary tags (same "form submits its whole state" model as the other
// fields), not a partial patch.
export async function renameIcon(fileId, name, category, subcategory, variant, tags) {
    const formData = new FormData();
    formData.append('name', name);
    formData.append('category', category);
    if (subcategory) formData.append('subcategory', subcategory);
    if (variant) formData.append('variant', variant);
    (tags || []).forEach(tag => {
        formData.append('tags', tag.subcategory ? `${tag.category}:${tag.subcategory}` : tag.category);
    });
    const res = await fetch(`${BASE}/${fileId}`, {
        method: 'PATCH',
        body: formData,
    });
    if (!res.ok) {
        throw new Error(`Failed to rename icon (${res.status})`);
    }
    return res.json();
}

// Phase 3g -- unpublishes an icon (removes both the object and its row).
export async function deleteIcon(fileId) {
    const res = await fetch(`${BASE}/${fileId}`, {
        method: 'DELETE',
    });
    if (!res.ok) {
        throw new Error(`Failed to delete icon (${res.status})`);
    }
}
