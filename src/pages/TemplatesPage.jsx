import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { brand, dashboard } from '@/theme/colors';
import { TemplatesSideBar, TemplatesHeader, TemplatesGrid, SubmitTemplateSelectorModal } from '@/features/templates';
import PublishModal from '@/features/sketch/components/PublishModal';
import { useAuth } from '@/features/auth';
import { useI18n } from '@/features/i18n';

const SIDEBAR_WIDTH = '232px';
const SIDEBAR_LEFT = '16px';
const TOPBAR_HEIGHT = '64px';

export default function TemplatesPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const { status } = useAuth();
    const { t } = useI18n();
    const isAnonymous = status === 'anonymous';

    // Read the active tab from URL search parameters, default to 'illustrations'.
    // Creators requires a session (GET /api/creator/v1 isn't guest-accessible) --
    // the sidebar already hides that nav entry for an anonymous visitor, but a
    // direct/typed ?tab=creators URL would otherwise still reach the broken grid.
    const rawActiveTab = searchParams.get('tab') || 'illustrations';
    const activeTab = (isAnonymous && rawActiveTab === 'creators') ? 'illustrations' : rawActiveTab;

    // State callback to change tab (updates URL)
    const setActiveTab = (tab) => {
        setSearchParams({ tab });
    };

    // Shared filters & layout state
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategory, setSelectedCategory] = useState(null); // Category string or null
    const [sortBy, setSortBy] = useState('newest'); // 'newest' | 'popular' | 'downloads' | 'name'
    const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'

    // Submit/Publish states
    const [isSelectorOpen, setIsSelectorOpen] = useState(false);
    const [selectedSketch, setSelectedSketch] = useState(null);
    const [isPublishFormOpen, setIsPublishFormOpen] = useState(false);

    // Reset filters on tab switch to prevent stale states
    useEffect(() => {
        setSearchQuery('');
        setSelectedCategory(null);
        setSortBy(activeTab === 'creators' ? 'popular' : 'newest');
        setViewMode('grid');
    }, [activeTab]);

    const handleSubmitTemplate = () => {
        setIsSelectorOpen(true);
    };

    const handleSelectFile = (sketch) => {
        setSelectedSketch(sketch);
        setIsSelectorOpen(false);
        setIsPublishFormOpen(true);
    };

    // Calculate heading/title based on selection
    const getPageTitle = () => {
        if (activeTab === 'illustrations') return t('templates.communityIllustrations');
        if (activeTab === 'posters') return t('templates.communityPosters');
        return t('templates.verifiedCreators');
    };

    return (
        <div style={{
            height: '100vh',
            overflow: 'hidden',
            background: dashboard.pageBg,
            fontFamily: 'Inter, sans-serif',
        }}>
            <style>{`
                @import url('https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Inter:wght@400;500;600&display=swap');
            `}</style>

            {/* Dynamic Templates Side Navigation (Only Discover and footer links left) */}
            <TemplatesSideBar
                activeTab={activeTab}
                setActiveTab={setActiveTab}
            />

            {/* Main Content Area */}
            <main style={{
                marginLeft: `calc(${SIDEBAR_LEFT} + ${SIDEBAR_WIDTH} + 24px)`,
                paddingTop: `calc(${TOPBAR_HEIGHT} + 24px)`,
                paddingRight: '32px',
                paddingBottom: '24px',
                height: `calc(100vh - ${TOPBAR_HEIGHT})`,
                boxSizing: 'border-box',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
            }}>
                <section style={{
                    marginBottom: '0px',
                    display: 'flex',
                    flexDirection: 'column',
                    flex: 1,
                    overflow: 'hidden',
                }}>
                    {/* Header Title */}
                    <h2 style={{
                        margin: '0 0 16px',
                        fontFamily: 'Manrope, sans-serif',
                        fontWeight: 700,
                        fontSize: '18px',
                        color: dashboard.sectionTitle,
                        letterSpacing: '-0.01em',
                    }}>
                        {getPageTitle()}
                    </h2>

                    {/* Wrapper div key triggers a fresh animate-tabFadeIn CSS keyframe animation on tab change */}
                    <div key={activeTab} className="animate-tabFadeIn" style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                        {/* Filter Header controls */}
                        <TemplatesHeader
                            activeTab={activeTab}
                            searchQuery={searchQuery}
                            setSearchQuery={setSearchQuery}
                            selectedCategory={selectedCategory}
                            setSelectedCategory={setSelectedCategory}
                            sortBy={sortBy}
                            setSortBy={setSortBy}
                            viewMode={viewMode}
                            setViewMode={setViewMode}
                            onSubmitTemplate={handleSubmitTemplate}
                        />

                        {/* Filtered Grid/List Results - Scrollable Content */}
                        <div 
                            style={{ 
                                flex: 1, 
                                overflowY: 'auto', 
                                paddingRight: '6px',
                                paddingBottom: '32px' 
                            }} 
                            className="custom-scrollbar"
                        >
                            <TemplatesGrid
                                activeTab={activeTab}
                                searchQuery={searchQuery}
                                selectedCategory={selectedCategory}
                                sortBy={sortBy}
                                viewMode={viewMode}
                            />
                        </div>
                    </div>
                </section>
            </main>

            {/* Submit / Publish Modals Flow */}
            <SubmitTemplateSelectorModal
                isOpen={isSelectorOpen}
                onClose={() => setIsSelectorOpen(false)}
                onSelectFile={handleSelectFile}
            />

            {selectedSketch && (
                <PublishModal
                    isOpen={isPublishFormOpen}
                    onClose={() => {
                        setIsPublishFormOpen(false);
                        setSelectedSketch(null);
                    }}
                    sketchId={selectedSketch.id}
                    sketchName={selectedSketch.name}
                    mode={selectedSketch.type === 3 ? 'poster' : 'illustration'}
                    activeSlideIndex={0}
                />
            )}
        </div>
    );
}
