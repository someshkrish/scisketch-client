import { BookOpen, FileText, Image, Link2, PenLine, Sparkles, StickyNote, Table2, Dna } from 'lucide-react';

/**
 * What each kind of note looks like. `labelKey` is an i18n key; colours are tints used for the small kind badge.
 * NOTE_KINDS (below) is what the add dropdown and the filter chips offer; KIND_META also covers older kinds so existing notes still render.
 */
export const KIND_META = {
    TEXT: { icon: StickyNote, color: '#2F8F6A', labelKey: 'notes.kind.TEXT' },
    LINK: { icon: Link2, color: '#3D6FB5', labelKey: 'notes.kind.LINK' },
    ARTICLE: { icon: FileText, color: '#3D6FB5', labelKey: 'notes.kind.ARTICLE' },
    IMAGE: { icon: Image, color: '#B5651D', labelKey: 'notes.kind.IMAGE' },
    FILE: { icon: FileText, color: '#A3414B', labelKey: 'notes.kind.FILE' },
    TABLE: { icon: Table2, color: '#6B5BA8', labelKey: 'notes.kind.TABLE' },
    AI_ANSWER: { icon: Sparkles, color: '#1F7A8C', labelKey: 'notes.kind.AI_ANSWER' },
    PAPER: { icon: BookOpen, color: '#7A5C1E', labelKey: 'notes.kind.PAPER' },
    PROTEIN: { icon: Dna, color: '#2F8F6A', labelKey: 'notes.kind.PROTEIN' },
    OWN: { icon: PenLine, color: '#2D4A3E', labelKey: 'notes.kind.OWN' },
};

// The one list of kinds a person works with: the Add a note type dropdown AND the filter chips on the notes page.
// FILE is the kind of a PDF note: the form shows a PDF picker for it and the server reads the PDF's text.
// Other kinds (own note, article, paper, AI answer, ...) can still exist on old or extension-saved notes and render via
// KIND_META; they show under "All".
export const NOTE_KINDS = ['TEXT', 'IMAGE', 'FILE', 'LINK'];

export const metaFor = (kind) => KIND_META[kind] || KIND_META.TEXT;

/** Small labelled badge colours: a faint tint of the kind colour behind its own text. */
export const badgeStyle = (color) => ({
    display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '2px 8px', borderRadius: '999px',
    background: `${color}1F`, color, fontFamily: 'Inter, sans-serif', fontSize: '11px', fontWeight: 600, whiteSpace: 'nowrap',
});

export const formatWhen = (value) => {
    if (!value) return '';
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString();
};
