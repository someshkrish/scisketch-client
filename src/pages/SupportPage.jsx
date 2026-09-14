import { useState } from 'react';
import { Mail, LifeBuoy, Copy, Check, Sparkles } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';

const SUPPORT_EMAIL = 'scisketchio.dev@gmail.com';

/**
 * We don't have a helpdesk domain/ticketing system yet, so this page's entire job is to
 * make emailing us feel like a good, low-friction option rather than a dead end -- warm
 * copy + a direct mailto: rather than a contact form we can't wire to anything yet.
 */
export default function SupportPage() {
    const [copied, setCopied] = useState(false);

    const handleCopy = () => {
        navigator.clipboard?.writeText(SUPPORT_EMAIL).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        }).catch(() => {});
    };

    return (
        <div style={{
            flex: 1,
            minHeight: 0,
            paddingBottom: '48px',
            boxSizing: 'border-box',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
        }}>
            <div style={{ width: '100%', maxWidth: '460px', textAlign: 'center' }}>
                <div style={{
                    width: '56px',
                    height: '56px',
                    borderRadius: '16px',
                    margin: '0 auto 20px',
                    background: `linear-gradient(135deg, ${brand.accent}, ${brand.primary})`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                }}>
                    <LifeBuoy size={26} color="#FFFFFF" strokeWidth={1.75} />
                </div>

                <h1 style={{
                    margin: '0 0 10px',
                    fontFamily: 'Manrope, sans-serif',
                    fontWeight: 700,
                    fontSize: '22px',
                    color: dashboard.sectionTitle,
                    letterSpacing: '-0.01em',
                }}>
                    We're here to help
                </h1>

                <p style={{
                    margin: '0 0 28px',
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '14px',
                    lineHeight: 1.6,
                    color: dashboard.sectionSubtitle,
                }}>
                    SciSketch is still early, so there's no ticket queue or chatbot standing between
                    you and an answer — just a small team reading every message ourselves. Stuck on
                    something, hit a bug, or have an idea for us? Send it over. We read every email
                    and reply personally.
                </p>

                <a
                    href={`mailto:${SUPPORT_EMAIL}`}
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        background: brand.primary,
                        color: '#FFFFFF',
                        textDecoration: 'none',
                        fontFamily: 'Inter, sans-serif',
                        fontWeight: 600,
                        fontSize: '14px',
                        padding: '12px 22px',
                        borderRadius: '10px',
                        transition: 'background 0.15s',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = brand.primaryHover; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = brand.primary; }}
                >
                    <Mail size={16} />
                    Email {SUPPORT_EMAIL}
                </a>

                <button
                    onClick={handleCopy}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        margin: '14px auto 0',
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '12.5px',
                        fontWeight: 500,
                        color: copied ? brand.accent : dashboard.sectionSubtitle,
                    }}
                >
                    {copied ? <Check size={13} /> : <Copy size={13} />}
                    {copied ? 'Copied to clipboard' : 'Copy email address'}
                </button>

                <div style={{
                    marginTop: '36px',
                    padding: '16px 18px',
                    background: dashboard.placeholderBg,
                    border: `1px solid ${dashboard.placeholderBorder}`,
                    borderRadius: '12px',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '10px',
                    textAlign: 'left',
                }}>
                    <Sparkles size={15} color={brand.accent} style={{ flexShrink: 0, marginTop: '1px' }} />
                    <span style={{
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '12.5px',
                        lineHeight: 1.55,
                        color: dashboard.sectionSubtitle,
                    }}>
                        Tip: the more detail you share — what you were doing, what you expected, and
                        a screenshot if you have one — the faster we can help.
                    </span>
                </div>
            </div>
        </div>
    );
}
