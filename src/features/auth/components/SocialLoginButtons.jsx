import { OAUTH_PROVIDERS, providerLabel } from '@/features/auth/providerIcons';
import { brand } from '@/theme/colors';
import { useI18n } from '@/features/i18n';

export { providerLabel };

/**
 * Icon-only social sign-in row. Providers come from the shared OAUTH_PROVIDERS config
 * (@/features/auth/providerIcons) -- adding a new one (e.g. Apple) later is a one-line
 * entry there, nothing to touch here or in AuthPage. `enabled` (from GET /auth/v1/me's
 * providers map) only dims the button -- it stays clickable either way: an unconfigured
 * provider's own /oauth/{id}/start still round-trips the caller back with
 * `?status=unconfigured` (see AuthPage's amber notice), which is the real signal, not a
 * disabled affordance here.
 */
export default function SocialLoginButtons({ providers = {}, onSelect }) {
    const { t } = useI18n();
    return (
        <div className="flex gap-3">
            {OAUTH_PROVIDERS.map(({ id, label, icon: Icon }) => {
                const enabled = !!providers[id]?.enabled;
                return (
                    <button
                        key={id}
                        type="button"
                        title={t('auth.continueWith', { provider: label })}
                        aria-label={t('auth.continueWith', { provider: label })}
                        onClick={() => onSelect(id)}
                        className="group relative flex h-14 flex-1 items-center justify-center rounded-2xl border bg-white transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_14px_32px_rgba(45,74,62,0.12)] active:translate-y-0 active:shadow-none"
                        style={{
                            borderColor: enabled ? brand.border : '#EDEEEC',
                            opacity: enabled ? 1 : 0.45,
                        }}
                    >
                        <Icon className="h-6 w-6 transition-transform duration-150 group-hover:scale-110" />
                    </button>
                );
            })}
        </div>
    );
}
