import { User, KeyRound, Users } from 'lucide-react';
import { CREATE_MENU, ORG_MANAGE_ITEMS, ORG_PLAN_ITEM, FOOTER_ITEMS } from '@/features/dashboard/navConfig';
import { createGraphProject } from '@/features/dashboard/createGraphProject';

function toCommand(item, group, t, extra = {}) {
    return { id: item.id, label: t(item.labelKey), icon: item.icon, path: item.path, group, ...extra };
}

// Graph has no bare route to link to -- like SideNavBar/SketchGrid, it mints a sketch
// first and lands directly on /analysis?projectId=<id> (see createGraphProject.js).
function toCreateCommand(item, t) {
    if (item.id === 'graph') {
        return toCommand(item, t('commandPalette.group.create'), t, {
            run: async (navigate) => {
                const project = await createGraphProject();
                navigate(`/analysis?projectId=${project.id}`);
            },
        });
    }
    return toCommand(item, t('commandPalette.group.create'), t);
}

/**
 * Flat list of everything the command palette can do, rebuilt on every open from the
 * caller's current `canManageOrg` (see OrganizationContext) and the active `t` (see
 * useI18n) -- Storage/Organization/Plan & Billing only appear for an OWNER/ADMIN, same
 * gate SideNavBar already uses for the exact same items (reused from navConfig.js, not
 * redefined here) and the same one the backend enforces via requireManagerMembership.
 * Everything else is open to any authenticated user.
 */
export function buildCommands({ canManageOrg, t }) {
    const settingsGroup = t('commandPalette.group.settings');
    const commands = [
        ...CREATE_MENU.map(item => toCreateCommand(item, t)),
        { id: 'account-settings', icon: User, label: t('commandPalette.accountSettings'), group: settingsGroup, path: '/dashboard/account' },
        {
            id: 'reset-password', icon: KeyRound, label: t('commandPalette.resetPassword'), group: settingsGroup,
            path: '/dashboard/account', keywords: ['change password', 'security'],
        },
        {
            id: 'join-org', icon: Users, label: t('commandPalette.joinOrganization'), group: settingsGroup,
            path: '/workspaces', keywords: ['workspace', 'invite code'],
        },
        ...FOOTER_ITEMS.map(item => toCommand(item, settingsGroup, t)),
    ];

    if (canManageOrg) {
        commands.push(
            ...ORG_MANAGE_ITEMS.map(item => toCommand(item, settingsGroup, t)),
            toCommand(ORG_PLAN_ITEM, settingsGroup, t, { keywords: ['license', 'billing', 'upgrade', 'seats'] }),
        );
    }

    return commands;
}

/** Plain substring match against the label plus any extra keywords -- no fuzzy scoring,
 * this list is short enough that a simple `includes` never feels wrong. */
export function filterCommands(commands, query) {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((cmd) => {
        const haystack = [cmd.label, ...(cmd.keywords || [])].join(' ').toLowerCase();
        return haystack.includes(q);
    });
}
