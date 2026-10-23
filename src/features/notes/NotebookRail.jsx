import { useState } from 'react';
import { Check, Inbox, Library, Notebook, Plus, X } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';
import { useI18n } from '@/features/i18n';

const row = (active) => ({
    display: 'flex', alignItems: 'center', gap: '9px', width: '100%', textAlign: 'left', cursor: 'pointer',
    background: active ? dashboard.sidebarActiveBg : 'transparent', border: 'none', borderRadius: '8px', padding: '8px 10px',
    fontFamily: 'Inter, sans-serif', fontSize: '13px', fontWeight: active ? 600 : 400,
    color: active ? dashboard.sidebarActiveText : dashboard.sidebarInactiveText,
});

const heading = {
    fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '11px', letterSpacing: '0.06em', textTransform: 'uppercase',
    color: dashboard.sectionSubtitle, margin: '14px 10px 6px',
};

/** Left column of the Notes page: the library views (all, Inbox) and the user's notebooks, with an inline "new notebook" box. */
export default function NotebookRail({ notebooks, inboxCount, totalCount, selection, onSelect, onCreate }) {
    const { t } = useI18n();
    const [adding, setAdding] = useState(false);
    const [name, setName] = useState('');
    const [busy, setBusy] = useState(false);

    const submit = async () => {
        const clean = name.trim();
        if (!clean || busy) return;
        setBusy(true);
        const ok = await onCreate(clean);
        setBusy(false);
        if (ok) { setName(''); setAdding(false); }
    };

    const item = (id, icon, label, count) => {
        const Icon = icon;
        return (
            <button key={id} type="button" style={row(selection === id)} onClick={() => onSelect(id)} aria-current={selection === id ? 'true' : undefined}>
                <Icon size={15} strokeWidth={selection === id ? 2.4 : 1.75} aria-hidden="true" style={{ flexShrink: 0 }} />
                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
                <span style={{ fontVariantNumeric: 'tabular-nums', color: dashboard.sectionSubtitle, fontWeight: 400 }}>{count}</span>
            </button>
        );
    };

    return (
        <nav aria-label={t('notes.notebooks')} style={{ padding: '4px 6px 12px' }}>
            <div style={heading}>{t('notes.library')}</div>
            {item('all', Library, t('notes.all'), totalCount)}
            {item('inbox', Inbox, t('notes.inbox'), inboxCount)}
            <div style={{ ...heading, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span>{t('notes.notebooks')}</span>
                <button
                    type="button"
                    onClick={() => setAdding((v) => !v)}
                    title={t('notes.newNotebook')}
                    aria-label={t('notes.newNotebook')}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', padding: '2px', color: brand.accent }}
                >
                    <Plus size={15} />
                </button>
            </div>
            {adding && (
                <div style={{ display: 'flex', gap: '4px', padding: '0 4px 8px' }}>
                    <input
                        autoFocus
                        value={name}
                        maxLength={100}
                        placeholder={t('notes.notebookName')}
                        aria-label={t('notes.notebookName')}
                        onChange={(e) => setName(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') submit(); if (e.key === 'Escape') setAdding(false); }}
                        style={{
                            flex: 1, minWidth: 0, boxSizing: 'border-box', border: `1px solid ${brand.border}`, borderRadius: '8px', padding: '6px 9px',
                            fontFamily: 'Inter, sans-serif', fontSize: '12.5px', outline: 'none', background: '#fff', color: brand.primary,
                        }}
                    />
                    <button type="button" onClick={submit} disabled={busy || !name.trim()} aria-label={t('notes.createNotebook')} title={t('notes.createNotebook')}
                        style={{ background: brand.primary, border: 'none', borderRadius: '8px', padding: '0 8px', cursor: 'pointer', opacity: busy || !name.trim() ? 0.5 : 1, display: 'flex', alignItems: 'center' }}>
                        <Check size={14} color="#fff" />
                    </button>
                    <button type="button" onClick={() => { setAdding(false); setName(''); }} aria-label={t('common.cancel')} title={t('common.cancel')}
                        style={{ background: 'none', border: `1px solid ${brand.border}`, borderRadius: '8px', padding: '0 8px', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                        <X size={14} color={dashboard.sectionSubtitle} />
                    </button>
                </div>
            )}
            {notebooks.map((nb) => item(nb.id, Notebook, nb.name, nb.noteCount))}
        </nav>
    );
}
