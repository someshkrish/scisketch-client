import { Plug } from 'lucide-react';
import { SiClaude, SiOpenai, SiPerplexity } from 'react-icons/si';
import { brand, dashboard } from '@/theme/colors';

/**
 * The logo shown for a connected app (consent screen and Account settings -> Connected apps).
 *
 * A brand logo is chosen from where the app's approvals are delivered (the host of its registered
 * redirect address), never from the name it gave itself. Anyone can register an app called
 * "Claude"; only the real one receives its one-time codes at claude.ai. The built-in browser
 * extension is recognised by its fixed client id. Everything else gets a neutral plug icon.
 */
const BRANDS = [
    { name: 'Claude', hosts: ['claude.ai'], icon: SiClaude, color: '#D97757' },
    { name: 'ChatGPT', hosts: ['chatgpt.com', 'chat.openai.com', 'openai.com'], icon: SiOpenai, color: '#10A37F' },
    { name: 'Perplexity', hosts: ['perplexity.ai'], icon: SiPerplexity, color: '#20808D' },
];

const EXTENSION_CLIENT_ID = 'scisketch-extension';

const hostMatches = (host, wanted) => host === wanted || host.endsWith(`.${wanted}`);

/** `{ kind: 'extension' | 'brand' | 'generic', brand? }` for an app. `hosts` are redirect hosts. */
export function appIdentity({ clientId, hosts = [] }) {
    if (clientId === EXTENSION_CLIENT_ID) return { kind: 'extension' };
    const found = BRANDS.find((b) => hosts.some((h) => b.hosts.some((w) => hostMatches(String(h).toLowerCase(), w))));
    return found ? { kind: 'brand', brand: found } : { kind: 'generic' };
}

export default function AppLogo({ clientId, hosts, size = 34 }) {
    const identity = appIdentity({ clientId, hosts });
    const glyph = Math.round(size * 0.56);
    let inner;
    if (identity.kind === 'extension') {
        inner = <img src="/logo-mark.png" alt="" width={glyph + 4} height={glyph + 4} style={{ objectFit: 'contain' }} />;
    } else if (identity.kind === 'brand') {
        const Icon = identity.brand.icon;
        inner = <Icon size={glyph} color={identity.brand.color} aria-hidden="true" />;
    } else {
        inner = <Plug size={glyph} color={brand.primary} aria-hidden="true" />;
    }
    return (
        <div
            title={identity.kind === 'brand' ? identity.brand.name : undefined}
            style={{
                width: `${size}px`, height: `${size}px`, borderRadius: `${Math.round(size / 3.8)}px`, flexShrink: 0,
                background: dashboard.searchBg, border: `1px solid ${brand.border}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
        >
            {inner}
        </div>
    );
}
