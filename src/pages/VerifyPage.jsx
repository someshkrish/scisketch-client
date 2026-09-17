import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BadgeCheck, Loader2 } from 'lucide-react';
import { getVerification } from '@/services';
import { brand } from '@/theme/colors';
import { useI18n } from '@/features/i18n';

/** Public, unauthenticated provenance page for a published creation -- the
 * target of a "verification link" someone can cite in a paper without an
 * account. No dashboard chrome, no auth check -- reachable by anyone. */
export default function VerifyPage() {
    const { publishedSketchId } = useParams();
    const { t } = useI18n();
    const [record, setRecord] = useState(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError('');
        getVerification(publishedSketchId)
            .then((data) => {
                if (!cancelled) setRecord(data);
            })
            .catch((err) => {
                if (!cancelled) setError(err.message || t('verify.notFound'));
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [publishedSketchId]);

    return (
        <div className="min-h-screen px-6 py-10" style={{ background: brand.surface }}>
            <div className="mx-auto max-w-2xl">
                <Link to="/" className="mb-8 inline-block">
                    <img src="/big%20logo%202.png" alt="SciSketch" className="h-8 w-auto object-contain" />
                </Link>

                {loading && (
                    <div className="flex items-center gap-3 text-sm" style={{ color: brand.primary }}>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {t('verify.loading')}
                    </div>
                )}

                {!loading && error && (
                    <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-700">
                        {error}
                    </div>
                )}

                {!loading && record && (
                    <div className="rounded-[28px] border border-black/5 bg-white p-8 shadow-[0_18px_60px_rgba(0,0,0,0.08)]">
                        <div
                            className="mb-5 flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium"
                            style={{ background: '#E8F5E9', color: brand.accent, width: 'fit-content' }}
                        >
                            <BadgeCheck className="h-3.5 w-3.5" />
                            {t('verify.badge')}
                        </div>

                        <h1 className="text-2xl font-semibold" style={{ color: brand.primary }}>
                            {record.title}
                        </h1>
                        <p className="mt-1 text-sm" style={{ color: '#5A6B63' }}>
                            {record.category}
                        </p>

                        {record.thumbnailUrl && (
                            <img
                                src={record.thumbnailUrl}
                                alt={record.title}
                                className="mt-6 w-full rounded-2xl border object-contain"
                                style={{ borderColor: brand.border, maxHeight: 420 }}
                            />
                        )}

                        <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
                            <div>
                                <dt className="font-medium" style={{ color: brand.primary }}>{t('verify.creator')}</dt>
                                <dd style={{ color: '#5A6B63' }}>
                                    {record.creator?.name}
                                    {record.creator?.institution ? ` · ${record.creator.institution}` : ''}
                                </dd>
                            </div>
                            <div>
                                <dt className="font-medium" style={{ color: brand.primary }}>{t('verify.published')}</dt>
                                <dd style={{ color: '#5A6B63' }}>
                                    {record.publishedAt ? new Date(record.publishedAt).toLocaleDateString() : '—'}
                                </dd>
                            </div>
                            <div className="col-span-2">
                                <dt className="font-medium" style={{ color: brand.primary }}>{t('verify.verificationId')}</dt>
                                <dd className="break-all font-mono text-xs" style={{ color: '#5A6B63' }}>
                                    {record.publishedSketchId}
                                </dd>
                            </div>
                        </dl>

                        {record.description && (
                            <div className="mt-6">
                                <h2 className="text-sm font-medium" style={{ color: brand.primary }}>{t('verify.description')}</h2>
                                <p className="mt-1 text-sm" style={{ color: '#5A6B63' }}>{record.description}</p>
                            </div>
                        )}
                        {record.acknowledgements && (
                            <div className="mt-4">
                                <h2 className="text-sm font-medium" style={{ color: brand.primary }}>{t('verify.acknowledgements')}</h2>
                                <p className="mt-1 text-sm" style={{ color: '#5A6B63' }}>{record.acknowledgements}</p>
                            </div>
                        )}
                        {record.references && (
                            <div className="mt-4">
                                <h2 className="text-sm font-medium" style={{ color: brand.primary }}>{t('verify.references')}</h2>
                                <p className="mt-1 whitespace-pre-line text-sm" style={{ color: '#5A6B63' }}>{record.references}</p>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
