import { useState } from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { brand, feedback } from '@/theme/colors';
import { submitJoinCode } from '@/services';
import { useI18n } from '@/features/i18n';

/**
 * "Have an invite code? Join a workspace" -- collapsed link that expands into a
 * 6-character code entry. Submitting only ever files a join REQUEST
 * (`POST /organizations/v1/join-requests`); it never adds the workspace to the
 * picker immediately -- an OWNER/ADMIN of that org still has to approve it, so
 * success here means "request sent," not "you're in." Deliberately doesn't call
 * useOrganization().refresh() on success since there's nothing new to show yet.
 */
export default function JoinWorkspaceForm() {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const [code, setCode] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);
    const [result, setResult] = useState(null); // joinRequestDto once sent

    const handleSubmit = async (e) => {
        e.preventDefault();
        const trimmed = code.trim();
        if (!trimmed) return;
        setSubmitting(true);
        setError(null);
        try {
            const request = await submitJoinCode(trimmed);
            setResult(request);
        } catch (err) {
            setError(err.message);
        } finally {
            setSubmitting(false);
        }
    };

    const reset = () => {
        setOpen(false);
        setCode('');
        setError(null);
        setResult(null);
    };

    if (result) {
        return (
            <div style={{ marginTop: '18px', padding: '14px 16px', borderRadius: '14px', background: feedback.success.bg, display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                <CheckCircle2 size={16} color={feedback.success.accent} style={{ flexShrink: 0, marginTop: '1px' }} />
                <div className="min-w-0">
                    <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '13px', color: feedback.success.text }}>
                        {t('workspace.join.requestSent', { org: result.orgName })}
                    </div>
                    <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#5A6B63', marginTop: '3px', lineHeight: 1.5 }}>
                        {t('workspace.join.approvalNotice')}
                    </div>
                    <button
                        onClick={reset}
                        style={{ marginTop: '8px', background: 'none', border: 'none', padding: 0, fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '12px', color: brand.primary, cursor: 'pointer', textDecoration: 'underline' }}
                    >
                        {t('workspace.join.done')}
                    </button>
                </div>
            </div>
        );
    }

    if (!open) {
        return (
            <button
                onClick={() => setOpen(true)}
                className="w-full"
                style={{ marginTop: '16px', textAlign: 'center', background: 'none', border: 'none', padding: '4px', fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '12.5px', color: brand.accent, cursor: 'pointer' }}
            >
                {t('workspace.join.prompt')}
            </button>
        );
    }

    const canSubmit = code.trim().length >= 4 && !submitting;

    return (
        <form onSubmit={handleSubmit} style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid rgba(0,0,0,0.06)' }}>
            <div style={{ fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '11px', letterSpacing: '0.04em', textTransform: 'uppercase', color: '#7A8C82', marginBottom: '6px' }}>
                {t('workspace.join.inviteCode')}
            </div>
            <div className="flex" style={{ gap: '8px' }}>
                <input
                    autoFocus
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 6))}
                    placeholder="XXXXXX"
                    className="flex-1 min-w-0"
                    style={{
                        fontFamily: "'Courier New', monospace", fontWeight: 700, fontSize: '16px', letterSpacing: '3px',
                        padding: '10px 12px', borderRadius: '10px', border: `1px solid ${brand.border}`, background: '#F1F5EF',
                        color: brand.primary, textAlign: 'center',
                    }}
                />
                <button
                    type="submit"
                    disabled={!canSubmit}
                    className="flex items-center flex-shrink-0"
                    style={{
                        gap: '6px', padding: '0 16px', borderRadius: '10px', border: 'none',
                        background: canSubmit ? brand.primary : '#A9B6AF', color: '#fff',
                        fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '13px',
                        cursor: canSubmit ? 'pointer' : 'not-allowed',
                    }}
                >
                    {submitting ? t('workspace.join.sending') : <>{t('workspace.join.join')} <ArrowRight size={13} /></>}
                </button>
            </div>
            {error && (
                <div style={{ marginTop: '8px', fontFamily: 'Inter, sans-serif', fontSize: '12px', color: feedback.error.text }}>
                    {error}
                </div>
            )}
            <button
                type="button"
                onClick={reset}
                style={{ marginTop: '10px', background: 'none', border: 'none', padding: 0, fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#5A6B63', cursor: 'pointer' }}
            >
                {t('common.cancel')}
            </button>
        </form>
    );
}
