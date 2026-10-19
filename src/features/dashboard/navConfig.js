import {
    HelpCircle, Database, ShieldCheck, LayoutTemplate,
    PenTool, Image, BarChart2, Building2, Users, NotebookPen,
} from 'lucide-react';

/**
 * Single source of truth for the dashboard's navigation items -- SideNavBar and the
 * command palette both render from these, instead of each keeping its own copy that
 * could drift (a path or an icon changing in one place but not the other).
 *
 * `labelKey` is a translation key (resolved via useI18n()'s `t()` at each render site) --
 * translating one entry here fixes every place that renders it at once.
 */

export const FOOTER_ITEMS = [
    { id: 'notes', icon: NotebookPen, labelKey: 'nav.notes', path: '/dashboard/notes' },
    { id: 'help', icon: HelpCircle, labelKey: 'nav.helpCenter', path: '/dashboard/support' },
];

// Visible only when the user's role in the *active* org is OWNER or ADMIN — a plain MEMBER
// can still switch into the workspace, just not manage it (every detail endpoint on that
// page 403s for a MEMBER regardless, this just avoids offering a link that always fails).
// Deliberately not gated on the platform-wide profile.role — that's a different, unrelated
// concept (global staff access), not this org's membership role.
// Storage lives here too, not in FOOTER_ITEMS: it now shows the org's combined usage
// across every active member (StorageController rolls up all of them, same as the
// Plan page's storageUsedGb), so it's exactly as owner/admin-only as Organization is.
export const ORG_MANAGE_ITEMS = [
    { id: 'storage', icon: Database, labelKey: 'nav.storage', path: '/dashboard/storage' },
    { id: 'organization', icon: Building2, labelKey: 'nav.organization', path: '/dashboard/organization' },
];

// Same OWNER/ADMIN gate as ORG_MANAGE_ITEMS -- the Plan & Billing tab lives inside
// OrganizationSettingsPage (?tab=plan), not a separate route, but is exactly as
// manager-only as the rest of that page.
export const ORG_PLAN_ITEM = {
    id: 'plan', icon: Building2, labelKey: 'nav.planBilling', path: '/dashboard/organization?tab=plan',
};

// Visible only to ADMIN — appended at render time, never in a base list, so a
// non-admin never even has the entries in the DOM to inspect.
export const ADMIN_FOOTER_ITEMS = [
    { id: 'admin-icons', icon: ShieldCheck, labelKey: 'nav.adminIcons', path: '/dashboard/admin/icons' },
    { id: 'admin-templates', icon: LayoutTemplate, labelKey: 'nav.adminTemplates', path: '/dashboard/admin/templates' },
    { id: 'admin-users', icon: Users, labelKey: 'nav.adminUsers', path: '/dashboard/admin/users' },
];

export const CREATE_MENU = [
    { id: 'illustration', icon: PenTool,   labelKey: 'nav.illustration',  path: '/illustration' },
    { id: 'poster',       icon: Image,     labelKey: 'nav.posterBuilder', path: '/poster' },
    // No 'path' -- creating a graph mints a sketch first (see createGraphProject.js) and
    // lands on /analysis?projectId=<id>; there's no bare route to link to directly.
    { id: 'graph',        icon: BarChart2, labelKey: 'nav.graph' },
];
