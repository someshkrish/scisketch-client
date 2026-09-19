/* ═══════════════════════════════════════════════════════════
   SciSketch — Centralized Theme Colours
   ═══════════════════════════════════════════════════════════
   Single source of truth for every colour used across the app.
   Import from here instead of hardcoding hex / rgba values.

   Organisation:
     brand.*       → Core identity colours (text, bg, borders)
     canvas.*      → Konva canvas editor colours
     ruler.*       → Ruler & grid overlay colours
     feedback.*    → Toast / message-box semantic colours
     ui.*          → Shared component colours (dropdowns, inputs…)
     chart.*       → Graph / chart default colours
     shapes.*      → Shape template defaults
   ═══════════════════════════════════════════════════════════ */

// ── Brand / Core ─────────────────────────────────────────
export const brand = {
  primary: '#2D4A3E',   // Dark jungle green — main text, buttons, active states
  primaryHover: '#1f352c',   // Darker shade — button hover
  primaryDeep: '#07634C',   // Deep green — CSS utility
  accent: '#2F8F6A',   // Teal green — focus rings, active toggles
  accentLight: '#4CAF8E',   // Lighter teal — transformer primary
  secondary: '#EFF1E9',   // Sage — panel backgrounds, subtle fills
  surface: '#FAFAF8',   // Off-white — page backgrounds
  surfaceLight: '#F2FBF7',   // Mint tint — light green utility
  surfaceMint: '#E8F5E9',   // Success background tint
  border: '#D1D5D0',   // Muted green-gray — borders, dividers
  slideActive: '#2ACC8B',   // Bright green — active slide indicator
  white: '#FFFFFF',   // Pure white
};

// ── Tailwind arbitrary-value helpers ─────────────────────
// Pre-built class fragments for the brand palette so Tailwind
// can tree-shake them (JIT needs to see the full literal).
export const tw = {
  textPrimary: 'text-[#2D4A3E]',
  bgPrimary: 'bg-[#2D4A3E]',
  borderPrimary: 'border-[#2D4A3E]',
  ringPrimary: 'ring-[#2D4A3E]',
  focusRingPrimary: 'focus:ring-[#2D4A3E]',
  focusBorderPrimary: 'focus:border-[#2D4A3E]',
  hoverBgPrimary: 'hover:bg-[#1f352c]',
  hoverTextPrimary: 'hover:text-[#2D4A3E]',
  hoverBorderPrimary: 'hover:border-[#2D4A3E]',
  groupHoverBgPrimary: 'group-hover:bg-[#2D4A3E]',
  groupHoverTextPrimary: 'group-hover:text-[#2D4A3E]',
  groupHoverTextSecondary: 'group-hover:text-[#EFF1E9]',

  textSecondary: 'text-[#EFF1E9]',
  bgSecondary: 'bg-[#EFF1E9]',
  hoverBgSecondary: 'hover:bg-[#EFF1E9]',
  borderSecondary: 'border-[#EFF1E9]',

  textAccent: 'text-[#2F8F6A]',
  bgAccent: 'bg-[#2F8F6A]',
  focusRingAccent: 'focus:ring-[#2F8F6A]',
  hoverTextAccent: 'hover:text-[#2F8F6A]',

  borderBorder: 'border-[#D1D5D0]',

  textInactive: 'text-[#555]',

  textSlideActive: 'text-[#2ACC8B]',
  borderSlideActive: 'border-[#2ACC8B]',
  hoverTextSlideActive: 'hover:text-[#2ACC8B]',
};

// ── Canvas / Editor ──────────────────────────────────────
export const canvas = {
  // Marquee / box-selection rectangle
  selectionFill: 'rgba(0,161,255,0.2)',
  selectionStroke: '#00A1FF',

  // Shape transformer (resize / rotate handles)
  transformerPrimary: '#4CAF8E',
  transformerGroup: '#9B59B6',
  transformerGroupDark: '#8E44AD',
  transformerAccent: '#356BFF',

  // Anchor styling
  anchorGreen: '#2F8F6A',
  anchorWhite: '#ffffff',
  innerStrokeWhite: 'rgba(255,255,255,0.6)',

  // Canvas-resize border
  borderGreen: '#6FCF97',
  highlightBox: '#6FCF97',

  // Alignment / spacing guides
  canvasGuide: '#4CAF8E',
  objectAlign: '#2F8F6A',
  spacingGuide: '#356BFF',
  rotationBound: '#4CAF8E',

  // Resize handles (poster grid)
  resizeHandleRest: '#a8d5b5',
  resizeHandleHover: '#6FCF97',
  resizeHandleActive: '#2F8F6A',
  resizeHandlePill: '#FFFFFF',
  resizeTooltipBg: '#2D4A3E',
  resizeTooltipText: '#FFFFFF',
};

// ── Ruler & Grid ─────────────────────────────────────────
export const ruler = {
  background: '#f8f9fa',
  tick: '#6c757d',
  text: '#495057',
  origin: '#dc3545',
  guideline: '#0066cc',
  guide: '#00A1FF',
  cursor: '#999',
  lockedGuide: '#999',
  border: '#dee2e6',
  menuText: '#333',
  menuHover: '#f0f0f0',
  tooltipBg: '#333',
  tooltipText: 'white',
  contextMenuBg: 'white',
};

export const grid = {
  stroke: '#e0e0e0',
};

// ── Feedback / Semantic (toasts, alerts) ─────────────────
export const feedback = {
  info: {
    bg: '#EFF1E9',
    border: '#2D4A3E',
    text: '#2D4A3E',
    accent: '#2D4A3E',
  },
  success: {
    bg: '#E8F5E9',
    border: '#2F8F6A',
    text: '#2F8F6A',
    accent: '#2F8F6A',
  },
  warning: {
    bg: '#FFF8E1',
    border: '#F59E0B',
    text: '#92400E',
    accent: '#F59E0B',
  },
  error: {
    bg: '#DC2626',
    border: '#DC2626',
    text: '#991B1B',
    accent: '#DC2626',
    bgLight: '#FEF2F2',
  },
  danger: {
    bg: '#DC2626',
    hover: '#B91C1C',
  },
};

// ── Shared UI Component Colours ──────────────────────────
export const ui = {
  tooltipBg: '#22332C',
  tooltipText: '#F3F7F5',
  shadow: 'rgba(0,0,0,0.15)',
  shadowLight: 'rgba(0,0,0,0.10)',
  shadowSubtle: 'rgba(0,0,0,0.04)',
  inactiveText: '#555',
  rangeFill: 'rgba(47, 143, 106, 0.45)',
  rangeTrack: '#d1d5db',
  shortcutsFabSize: 44,
  shortcutsFabOffset: 16,
  shortcutsIconSize: 18,
  shortcutsFabBg: '#2D4A3E',
  shortcutsFabHoverBg: '#1f352c',
  shortcutsFabText: '#EFF1E9',
  shortcutsPanelBg: '#FFFFFF',
  shortcutsPanelBorder: '#D1D5D0',
  shortcutsPanelTitle: '#2D4A3E',
  shortcutsPanelText: '#374151',
  shortcutsPanelKey: '#2D4A3E',
  shortcutsPanelWidth: 340,
  shortcutsPanelMaxHeight: 600,
};

// ── Chart / Graph defaults ───────────────────────────────
export const chart = {
  modernPalette: [
    '#2563EB', '#DC2626', '#16A34A', '#D97706', '#9333EA', '#0891B2',
  ],
  titleText: '#1e293b',
  axisText: '#475569',
  axisLine: '#334155',
  tickColor: '#334155',
  legendBg: 'rgba(255,255,255,0.8)',
  legendBorder: '#E2E8F0',
  hoverLabelBg: '#FFF',
  hoverLabelBorder: '#E2E8F0',
  markerLine: 'white',
  markerBorder: '#334155',
  boxLine: '#334155',
  boxFill: 'rgba(255,255,255,0.3)',
  meanLine: '#000',
  outlierPoint: '#1e293b',
  darkBlueBorder: '#1e3a8a',
  gridLine: '#e5e7eb',
  gridFill: 'rgba(0,0,0,0)',
  plotBg: 'white',
  paperBg: 'white',
};

// ── Shape Template Defaults ──────────────────────────────
export const shapes = {
  defaultFill: '#4A90E2',
  templateFill: '#CBD5E1',
  templateStroke: '#475569',
  fallbackFill: '#000',
  fallbackStroke: 'transparent',
};

// ── PDB / Protein Viewer ─────────────────────────────────
export const pdb = {
  btnBg: brand.primary,       // #2D4A3E
  btnHover: brand.primaryHover,  // #1f352c
  btnText: brand.white,
  panelBg: '#FCFDFB',
  panelBorder: '#D7DED6',
  panelHeaderBg: '#EEF2EA',
  panelHeaderBorder: '#DDE5DA',
  panelShadow: 'rgba(19, 34, 28, 0.12)',
  filterBg: '#EEF2EC',
  filterText: '#6E7A72',
  filterActiveBg: brand.white,
  filterActiveText: brand.primary,
  filterActiveBorder: '#BFD1C4',
  tileBg: '#F6F8F5',
  tileBorder: '#D8E0D8',
  tileHoverBorder: '#7EAF97',
  tileHoverShadow: 'rgba(45, 74, 62, 0.10)',
  tileMuted: '#8D988F',
  tileHint: '#5F7267',
  badgeBg: '#E6F1EB',
  badgeText: '#2F8F6A',
  badgeIcon: '#2F8F6A',
  detailCardBg: '#FFFFFF',
  detailCardBorder: '#DCE5DD',
  detailCardShadow: 'rgba(18, 32, 26, 0.12)',
  detailTitle: '#223329',
  detailText: '#425146',
  detailMeta: '#64736B',
  detailHint: '#2F8F6A',
  menuIcon: '#2F8F6A',
  menuDanger: '#C2413A',
  menuDangerBg: '#FCEDEA',
  dangerBorder: '#F3C8C1',
  subtleBg: '#F4F7F3',
  subtleBorder: '#E4EBE4',
  infoBg: brand.surfaceLight,  // #F2FBF7
  infoText: brand.primary,
  focusRing: brand.accent,        // #2F8F6A
  focusBorder: brand.accent,
  activeOption: brand.accent,
  activeOptionBg: '#E8F5EF',
  activeOptionRing: brand.accentLight,   // #4CAF8E
  sectionTitle: brand.primary,
  spinnerColor: brand.accent,
  editPanelBorder: brand.border,
  sliderTrack: '#E5E7EB',
  sliderFill: brand.accent,
  resetText: brand.accent,
  crownBadge: '#D97706',
};

export const profile = {
  chipBg: 'rgba(255,255,255,0.92)',
  chipBorder: '#E2E8E1',
  chipShadow: 'rgba(24, 39, 32, 0.10)',
  chipText: brand.primary,
  chipSubtext: '#607067',
  menuBg: '#FCFDFB',
  menuBorder: '#D7DED6',
  menuShadow: 'rgba(18, 32, 26, 0.16)',
  menuHeaderBg: '#EEF3EE',
  menuText: brand.primary,
  menuSubtext: '#5E6C65',
  menuRule: '#E3E9E3',
  menuMetaIcon: '#6B7B72',
  menuItemHoverBg: '#EEF3EE',
  actionBg: brand.primary,
  actionHover: brand.primaryHover,
  actionText: brand.white,
};

// ── Colour Picker Palette (CanvasSettings) ───────────────
export const pickerPalette = {
  grays: ['#FFFFFF', '#F8F9FA', '#E9ECEF', '#DEE2E6', '#CED4DA', '#ADB5BD', '#6C757D', '#343A40', '#212529'],
  blues: ['#2563EB', '#3B82F6', '#60A5FA'],
  greens: ['#059669', '#10B981', '#34D399'],
  reds: ['#DC2626', '#EF4444', '#F87171'],
  ambers: ['#D97706', '#F59E0B', '#FBBF24'],
  violets: ['#7C3AED', '#8B5CF6', '#A78BFA'],
};

// ── Rainbow Conic Gradient (Colour Picker) ───────────────
export const rainbow = ['#ff6f61', '#e8932c', '#fdfd96', '#39e82c', '#779ecb', '#aa38e8'];

// ── Password Strength Meter ──────────────────────────────
// Indexed 0-4 (score from features/auth/passwordPolicy.evaluatePassword).
export const strength = {
  track: brand.border,
  levels: [feedback.error.accent, feedback.warning.accent, pickerPalette.ambers[2], brand.accent, brand.primaryDeep],
};

// ── Dashboard / Home Page ────────────────────────────────
// Sourced from the Stitch "Synthesis Pro" design spec.
// All Dashboard components MUST import from here — no inline hex values.
export const dashboard = {
  // Layout backgrounds
  sidebarBg: '#EFF1E9',           // secondary/panel — sidebar surface
  sidebarActiveBg: '#E2E8E0',     // hovered / active nav item fill
  sidebarActiveText: '#2D4A3E',   // on_primary — active nav link text
  sidebarInactiveText: '#5A6B63', // subdued nav link text
  topBarBg: '#FFFFFF',            // top nav background
  topBarShadow: '0 1px 3px rgba(45, 74, 62, 0.06)', // subtle separator
  pageBg: '#FAFAF8',              // surface — main page background

  // Cards (split-height: preview + info)
  cardPreviewBg: '#EBF0E8',       // tonal bg shown when no thumbnail
  cardInfoBg: '#FFFFFF',          // bottom info section of card
  cardShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.08)',
  cardHoverShadow: '0 8px 16px -2px rgba(0, 0, 0, 0.10)',
  cardRadius: '8px',

  // Section headings
  sectionTitle: '#181d1a',        // on_surface — section header text
  sectionSubtitle: '#5A6B63',     // muted descriptor text

  // Create New button — gradient CTA
  createBtnGradientStart: '#163328', // primary (deep)
  createBtnGradientEnd: '#2D4A3E',   // primary_container
  createBtnText: '#FFFFFF',

  // Placeholder / coming-soon sections
  placeholderBg: '#F4F7F2',       // light sage tint
  placeholderBorder: 'rgba(209, 213, 208, 0.4)', // border at 40% opacity
  placeholderText: '#7A8C82',     // muted hint text

  // 3-dot context menu
  menuBg: '#FFFFFF',
  menuShadow: '0 8px 24px rgba(24, 29, 26, 0.10)',
  menuDanger: '#BA1A1A',          // error — delete action
  menuDangerBg: '#FFDAD6',        // error_container

  // Search bar
  searchBg: '#F1F5EF',            // surface_container_low
  searchText: '#2D4A3E',          // on_surface ≈ primary

  // Tag / chip
  chipBg: '#98F5C9',              // secondary_container
  chipText: '#007350',            // on_secondary_container

  // Empty state
  emptyIcon: '#B0C4BA',
  emptyText: '#7A8C82',
};

