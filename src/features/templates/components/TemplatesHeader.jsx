import { Search, ChevronDown, LayoutGrid, List } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';
import { CustomDropdown } from '@/components/ui';

const ILLUSTRATION_CATEGORIES = [
    'AI & Drug Discovery',
    'Top Disease Mechanisms',
    'Activity Sheets',
    'Agriculture & Plants',
    'Anatomy & Clinical',
    'Cancer',
    'Chemistry',
    'E-Cards',
    'Ecology'
];

const POSTER_LAYOUTS = ['Landscape', 'Portrait', 'Square'];

const categoryOptions = [
    { value: '', label: 'All Categories' },
    ...ILLUSTRATION_CATEGORIES.map(cat => ({ value: cat, label: cat }))
];

const layoutOptions = [
    { value: '', label: 'All Layouts' },
    ...POSTER_LAYOUTS.map(layout => ({ value: layout, label: layout }))
];

const creatorSortOptions = [
    { value: 'popular', label: 'Popular' },
    { value: 'name', label: 'Alphabetical' }
];

const templateSortOptions = [
    { value: 'newest', label: 'Newest first' },
    { value: 'popular', label: 'Popular' },
    { value: 'downloads', label: 'Most downloaded' }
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
    const isCreators = activeTab === 'creators';

    const getPlaceholder = () => {
        if (activeTab === 'illustrations') return 'Search illustrations...';
        if (activeTab === 'posters') return 'Search posters...';
        return 'Search creators...';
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
                    Submit a template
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
                            title="Grid View"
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
                            title="List View"
                        >
                            <List size={15} style={{ color: viewMode === 'list' ? brand.primary : dashboard.sidebarInactiveText }} />
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
