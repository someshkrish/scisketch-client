import { Search, ChevronDown, LayoutGrid, List } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';
import { CustomDropdown } from '@/components/ui';
import { useI18n } from '@/features/i18n';

// `value` is the literal string sent to the backend (matched against real category/
// layout data server-side) and must stay in English regardless of locale -- only
// `labelKey` (resolved via t() in the component) is ever shown to the user.
const ILLUSTRATION_CATEGORIES = [
    { value: 'AI & Drug Discovery', labelKey: 'templates.category.aiDrugDiscovery' },
    { value: 'Top Disease Mechanisms', labelKey: 'templates.category.topDiseaseMechanisms' },
    { value: 'Activity Sheets', labelKey: 'templates.category.activitySheets' },
    { value: 'Agriculture & Plants', labelKey: 'templates.category.agriculturePlants' },
    { value: 'Anatomy & Clinical', labelKey: 'templates.category.anatomyClinical' },
    { value: 'Cancer', labelKey: 'templates.category.cancer' },
    { value: 'Chemistry', labelKey: 'templates.category.chemistry' },
    { value: 'E-Cards', labelKey: 'templates.category.eCards' },
    { value: 'Ecology', labelKey: 'templates.category.ecology' },
];

const POSTER_LAYOUTS = [
    { value: 'Landscape', labelKey: 'templates.layout.landscape' },
    { value: 'Portrait', labelKey: 'templates.layout.portrait' },
    { value: 'Square', labelKey: 'templates.layout.square' },
];

export default function TemplatesHeader({
    activeTab,
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    sortBy,
    setSortBy,
    viewMode,
    setViewMode,
    onSubmitTemplate
}) {
    const { t } = useI18n();
    const isCreators = activeTab === 'creators';

    const categoryOptions = [
        { value: '', label: t('templates.allCategories') },
        ...ILLUSTRATION_CATEGORIES.map(cat => ({ value: cat.value, label: t(cat.labelKey) })),
    ];
    const layoutOptions = [
        { value: '', label: t('templates.allLayouts') },
        ...POSTER_LAYOUTS.map(layout => ({ value: layout.value, label: t(layout.labelKey) })),
    ];
    const creatorSortOptions = [
        { value: 'popular', label: t('templates.sort.popular') },
        { value: 'name', label: t('templates.sort.alphabetical') },
    ];
    const templateSortOptions = [
        { value: 'newest', label: t('templates.sort.newestFirst') },
        { value: 'popular', label: t('templates.sort.popular') },
        { value: 'downloads', label: t('templates.sort.mostDownloaded') },
    ];

    const getPlaceholder = () => {
        if (activeTab === 'illustrations') return t('templates.searchIllustrations');
        if (activeTab === 'posters') return t('templates.searchPosters');
        return t('templates.searchCreators');
    };

    return (
        <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            marginBottom: '24px',
            flexWrap: 'wrap'
        }}>
            {/* Left: Premium Search Bar + Dropdown Filter */}
            <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                flex: '1',
                minWidth: '280px',
                maxWidth: '680px',
            }}>
                {/* Search Bar Input */}
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    background: '#ffffff',
                    border: '1px solid #E2E8F0',
                    borderRadius: '8px',
                    padding: '8px 14px',
                    flex: '1',
                    boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.02)',
                    transition: 'border-color 0.15s'
                }}
                onFocusCapture={e => e.currentTarget.style.borderColor = brand.accent}
                onBlurCapture={e => e.currentTarget.style.borderColor = '#E2E8F0'}
                >
                    <Search size={16} style={{ color: dashboard.sidebarInactiveText }} />
                    <input
                        type="text"
                        placeholder={getPlaceholder()}
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        style={{
                            border: 'none',
                            outline: 'none',
                            width: '100%',
                            fontFamily: 'Inter, sans-serif',
                            fontSize: '14px',
                            color: brand.primary,
                            background: 'transparent'
                        }}
                    />
                </div>

                {/* Dropdown Category Filter (switches dynamically based on tab choice) */}
                {!isCreators && (
                    <div style={{ minWidth: '168px', flexShrink: 0 }}>
                        <CustomDropdown
                            value={selectedCategory || ''}
                            onChange={val => setSelectedCategory(val || null)}
                            options={activeTab === 'illustrations' ? categoryOptions : layoutOptions}
                            menuWidth={180}
                            buttonClassName="border border-[#E2E8F0] hover:border-[#CBD5E1] rounded-lg px-3.5 py-2 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.02)] h-[38px] text-[13px] font-medium text-gray-700 w-full"
                        />
                    </div>
                )}
            </div>

            {/* Right: Actions Row */}
            <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                flexWrap: 'wrap'
            }}>
                {/* Submit Template Button */}
                <button
                    disabled={isCreators}
                    onClick={onSubmitTemplate}
                    style={{
                        background: isCreators ? 'rgba(45, 74, 62, 0.1)' : brand.primary,
                        color: isCreators ? dashboard.sidebarInactiveText : '#ffffff',
                        border: 'none',
                        cursor: isCreators ? 'not-allowed' : 'pointer',
                        fontFamily: 'Manrope, sans-serif',
                        fontSize: '13px',
                        fontWeight: 600,
                        padding: '10px 18px',
                        borderRadius: '8px',
                        transition: 'background 0.15s, opacity 0.15s',
                        boxShadow: isCreators ? 'none' : '0 2px 6px rgba(45, 74, 62, 0.15)'
                    }}
                    onMouseEnter={e => {
                        if (!isCreators) e.currentTarget.style.background = brand.primaryHover;
                    }}
                    onMouseLeave={e => {
                        if (!isCreators) e.currentTarget.style.background = brand.primary;
                    }}
                >
                    {t('templates.submitATemplate')}
                </button>

                {/* Sort Dropdown */}
                <div style={{ minWidth: '136px' }}>
                    <CustomDropdown
                        value={sortBy}
                        onChange={setSortBy}
                        options={isCreators ? creatorSortOptions : templateSortOptions}
                        menuWidth={160}
                        buttonClassName="border border-[#E2E8F0] hover:border-[#CBD5E1] rounded-lg px-3.5 py-2 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.02)] h-[38px] text-[13px] font-medium text-gray-700 w-full"
                    />
                </div>

                {/* Grid/List Toggle (Hidden for Creators) */}
                {!isCreators && (
                    <div style={{
                        display: 'flex',
                        background: '#ffffff',
                        border: '1px solid #E2E8F0',
                        borderRadius: '8px',
                        padding: '3px',
                        gap: '2px',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.02)'
                    }}>
                        <button
                            onClick={() => setViewMode('grid')}
                            style={{
                                background: viewMode === 'grid' ? brand.secondary : 'transparent',
                                border: 'none',
                                cursor: 'pointer',
                                padding: '6px',
                                borderRadius: '6px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                transition: 'background 0.15s'
                            }}
                            title={t('templates.gridView')}
                        >
                            <LayoutGrid size={15} style={{ color: viewMode === 'grid' ? brand.primary : dashboard.sidebarInactiveText }} />
                        </button>
                        <button
                            onClick={() => setViewMode('list')}
                            style={{
                                background: viewMode === 'list' ? brand.secondary : 'transparent',
                                border: 'none',
                                cursor: 'pointer',
                                padding: '6px',
                                borderRadius: '6px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                transition: 'background 0.15s'
                            }}
                            title={t('templates.listView')}
                        >
                            <List size={15} style={{ color: viewMode === 'list' ? brand.primary : dashboard.sidebarInactiveText }} />
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
