import { Flag } from 'lucide-react';
import { useI18n } from '@/features/i18n';

/**
 * One line telling the owner that a final revision is in effect: what people the sketch is shared with see
 * (`kind="share"`) or what publishing takes (`kind="publish"`) is that revision, not the working copy.
 */
export default function FinalRevisionBanner({ kind, name }) {
    const { t } = useI18n();
    if (!name) return null;
    return (
        <div role="note" style={{ display: 'flex', gap: 8, alignItems: 'flex-start', background: '#EAF7F2', color: '#085041', borderRadius: 10, padding: '8px 10px', fontSize: 12, lineHeight: 1.45 }}>
            <Flag size={14} style={{ marginTop: 2, flex: 'none' }} />
            <span>{t(kind === 'share' ? 'revision.final.shareBanner' : 'revision.final.publishBanner', { name })}</span>
        </div>
    );
}
