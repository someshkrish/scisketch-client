/**
 * notesApi.js
 * Client-side wrappers for the Notes API (/notes/v1): notebooks, notes, and saving a new note. Everything is
 * private to the signed-in user. Errors carry the server's stable `code` so the page can show `notes.error.<code>`.
 */

const BASE = '/api/notes/v1';

async function request(path, { method = 'GET', body } = {}) {
    const res = await fetch(`${BASE}${path}`, {
        method,
        credentials: 'include',
        headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 204) return null;
    let payload = null;
    try {
        payload = await res.json();
    } catch {
        payload = null;
    }
    if (!res.ok) {
        const err = new Error(payload?.message || `Notes request failed (${res.status})`);
        err.status = res.status;
        err.code = payload?.error || 'generic';
        throw err;
    }
    return payload;
}

/** { notebooks: [{ id, name, description, noteCount, ... }], inboxCount, totalCount } */
export const listNotebooks = () => request('/notebooks');

export const createNotebook = ({ name, description }) => request('/notebooks', { method: 'POST', body: { name, description } });

export const renameNotebook = (id, name) => request(`/notebooks/${encodeURIComponent(id)}`, { method: 'PATCH', body: { name } });

/** Removes the notebook only; its notes stay in the library. */
export const deleteNotebook = (id) => request(`/notebooks/${encodeURIComponent(id)}`, { method: 'DELETE' });

/**
 * `filter`: { notebookId, inbox, kind, tag, q, page, size }. -> { notes, total, page, size }
 * Notes in a list carry an excerpt, not their full text.
 */
export function listNotes({ notebookId, inbox, kind, tag, q, page = 0, size = 24 } = {}) {
    const params = new URLSearchParams();
    if (inbox) params.set('inbox', 'true');
    else if (notebookId) params.set('notebookId', notebookId);
    if (kind) params.set('kind', kind);
    if (tag) params.set('tag', tag);
    if (q) params.set('q', q);
    params.set('page', String(page));
    params.set('size', String(size));
    return request(`/notes?${params}`);
}

/** The full note, including its text. */
export const getNote = (id) => request(`/notes/${encodeURIComponent(id)}`);

/** Saves a note. -> { status: 'created' | 'existing', note } (saving the same thing twice returns the existing note). */
export const captureNote = (note) => request('/capture', { method: 'POST', body: note });

// One multipart upload that becomes a note (a picture or a PDF); errors carry the server's `code`.
async function postFileNote(path, { file, title, whySaved, tags = [], notebookIds = [], clientCaptureId }, tooLargeCode) {
    const form = new FormData();
    form.append('file', file);
    if (title) form.append('title', title);
    if (whySaved) form.append('whySaved', whySaved);
    if (tags.length) form.append('tags', tags.join(','));
    if (notebookIds.length) form.append('notebookIds', notebookIds.join(','));
    if (clientCaptureId) form.append('clientCaptureId', clientCaptureId);
    const res = await fetch(`${BASE}${path}`, { method: 'POST', credentials: 'include', body: form });
    let payload = null;
    try {
        payload = await res.json();
    } catch {
        payload = null;
    }
    if (!res.ok) {
        const err = new Error(payload?.message || `Notes request failed (${res.status})`);
        err.status = res.status;
        err.code = payload?.error || (res.status === 413 ? tooLargeCode : 'generic');
        throw err;
    }
    return payload;
}

/**
 * Saves a picture (a chosen file or a pasted screenshot) as a note. -> { status: 'created' | 'existing', note }
 * The server stores it as one of the user's uploads and checks what the bytes really are. Sending the same picture
 * again returns the existing note.
 */
export const captureImageNote = (args) => postFileNote('/capture/image', args, 'image_too_large');

/**
 * Saves a PDF as a note (the web app only): multipart `POST /notes/v1/capture/pdf`. The server stores the file, reads its text
 * so assistants can use it, and answers like captureImageNote; the error `code` can also be unsupported_pdf, pdf_too_large,
 * unreadable_pdf (damaged or password-protected) or pdf_unavailable.
 */
export const capturePdfNote = (args) => postFileNote('/capture/pdf', args, 'pdf_too_large');

export const updateNote = (id, changes) => request(`/notes/${encodeURIComponent(id)}`, { method: 'PATCH', body: changes });

export const deleteNote = (id) => request(`/notes/${encodeURIComponent(id)}`, { method: 'DELETE' });

export const addNoteToNotebook = (notebookId, noteId) =>
    request(`/notebooks/${encodeURIComponent(notebookId)}/notes/${encodeURIComponent(noteId)}`, { method: 'PUT' });

export const removeNoteFromNotebook = (notebookId, noteId) =>
    request(`/notebooks/${encodeURIComponent(notebookId)}/notes/${encodeURIComponent(noteId)}`, { method: 'DELETE' });
