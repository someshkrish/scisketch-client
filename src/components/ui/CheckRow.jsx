import { Check } from 'lucide-react';
import { brand } from '@/theme/colors';

/**
 * One labelled tick box in a list of choices (e.g. the permissions on the OAuth consent screen).
 * A real checkbox underneath, so keyboard and screen readers work; the visible box is drawn in the
 * app's own colours.
 *
 * Props: `checked`, `onChange(nextChecked)`, `label`, `description` (optional second line),
 * `disabled`.
 */
export default function CheckRow({ checked, onChange, label, description, disabled = false }) {
    return (
        <label
            style={{
                display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '8px 0',
                cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.6 : 1,
            }}
        >
            <input
                type="checkbox"
                checked={checked}
                disabled={disabled}
                onChange={(e) => onChange(e.target.checked)}
                style={{ position: 'absolute', opacity: 0, width: 0, height: 0 }}
            />
            <span
                aria-hidden="true"
                style={{
                    width: '18px', height: '18px', borderRadius: '5px', flexShrink: 0, marginTop: '1px',
                    border: `1.5px solid ${checked ? brand.primary : brand.border}`,
                    background: checked ? brand.primary : '#fff',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
            >
                {checked && <Check size={12} color="#fff" strokeWidth={3} />}
            </span>
            <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontFamily: 'Inter, sans-serif', fontSize: '13.5px', color: brand.primary }}>
                    {label}
                </span>
                {description && (
                    <span style={{ display: 'block', fontFamily: 'Inter, sans-serif', fontSize: '11.5px', color: '#6b7a72', marginTop: '2px' }}>
                        {description}
                    </span>
                )}
            </span>
        </label>
    );
}
