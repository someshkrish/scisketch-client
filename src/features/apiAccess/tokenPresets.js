/**
 * Scope presets for the "create API token" dialog. Delete scopes are deliberately in NO preset:
 * they have to be ticked one by one (see MCP_INTEGRATION_PLAN.md §2). The server is the source of
 * truth for which scopes exist -- presets are intersected with its catalogue so a preset can never
 * name a scope the server doesn't know.
 */
const READ_ONLY = ['profile:read', 'library:read', 'sketch:read', 'dataset:read', 'graph:read'];

export const TOKEN_PRESETS = {
    readOnly: READ_ONLY,
    illustrations: [...READ_ONLY, 'sketch:write', 'export:create'],
    graphs: [...READ_ONLY, 'dataset:write', 'graph:write'],
    // Read and write the user's notes and notebooks. Deleting notes is a separate permission and is in no preset.
    notes: [...READ_ONLY, 'notes:read', 'notes:write'],
    // 'standard' = everything non-destructive; resolved against the catalogue at use time.
    standard: null,
};

export const PRESET_ORDER = ['readOnly', 'illustrations', 'graphs', 'notes', 'standard', 'custom'];

export const EXPIRY_CHOICES = [30, 90, 365];
export const DEFAULT_EXPIRY_DAYS = 90;

/** Scopes for `preset`, limited to what the server's catalogue offers. */
export function scopesForPreset(preset, catalogue) {
    const known = new Set(catalogue.map((s) => s.scope));
    if (preset === 'standard') {
        return catalogue.filter((s) => !s.destructive).map((s) => s.scope);
    }
    return (TOKEN_PRESETS[preset] || []).filter((s) => known.has(s));
}
