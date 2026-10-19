import { Pin } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';
import { useI18n } from '@/features/i18n';
import { badgeStyle, formatWhen, metaFor } from './kinds';

/** One note in the grid: kind, title, a short excerpt and where it came from. Selecting it opens the detail panel. */
export default function NoteCard({ note, selected, onSelect }) {
    const { t } = useI18n();
    const meta = metaFor(note.kind);
    const Icon = meta.icon;
    return (
        <button
            type="button"
            onClick={() => onSelect(note.id)}
            aria-pressed={selected}
            style={{
                textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0, cursor: 'pointer',
                background: '#fff', borderRadius: '12px', padding: '12px 14px',
                border: `1px solid ${selected ? brand.accent : brand.border}`,
                boxShadow: selected ? `0 0 0 2px ${brand.accent}33` : 'none',
            }}
        >
            {note.kind === 'IMAGE' && note.fileId && (
                <img
                    src={`/api/s3/download/${encodeURIComponent(note.fileId)}`}
                    alt=""
                    loading="lazy"
                    style={{ width: '100%', height: '84px', objectFit: 'cover', borderRadius: '8px', background: dashboard.searchBg }}
                />
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <span style={badgeStyle(meta.color)}>
                    <Icon size={12} aria-hidden="true" />
                    {t(meta.labelKey)}
                </span>
                {note.pinned && <Pin size={12} color={brand.accent} aria-label={t('notes.pinned')} />}
                {!note.verbatim && (
                    <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '11px', color: '#92400E', background: '#FFF7E6', borderRadius: '6px', padding: '1px 7px' }}>
                        {t('notes.notVerbatim')}
                    </span>
                )}
            </div>
            <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '13.5px', color: dashboard.sectionTitle, lineHeight: 1.35, overflowWrap: 'anywhere' }}>
                {note.title}
            </div>
            {note.excerpt && note.excerpt !== note.title && (
                <div style={{
                    fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: dashboard.sectionSubtitle, lineHeight: 1.5, overflowWrap: 'anywhere',
                    display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                }}>
                    {note.excerpt}
                </div>
            )}
            <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '11.5px', color: dashboard.sectionSubtitle, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {[note.sourceDomain, formatWhen(note.createdAt)].filter(Boolean).join(' · ')}
            </div>
        </button>
    );
}
