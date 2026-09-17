import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { brand, dashboard } from '@/theme/colors';
import { EyeOff, RefreshCw } from 'lucide-react';
import IllustrationCard from './IllustrationCard';
import PosterCard from './PosterCard';
import CreatorCard from './CreatorCard';
import TemplateDetailModal from './TemplateDetailModal';
import { listPublishedTemplates, listCreators } from '@/services';
import { useI18n } from '@/features/i18n';

import { mockCreators } from '../data/mockTemplates';

export default function TemplatesGrid({
    activeTab,
    searchQuery,
    selectedCategory,
    sortBy,
    viewMode
}) {
    const { t } = useI18n();
    const [searchParams, setSearchParams] = useSearchParams();
    const detailParam = searchParams.get('detail');

    const [items, setItems] = useState([]);
    const [initialLoading, setInitialLoading] = useState(true);
    const [isFetching, setIsFetching] = useState(false);
    const [error, setError] = useState(null);
    const [selectedDetailId, setSelectedDetailId] = useState(detailParam || null);
    
    // Pagination & scrolling state
    const [page, setPage] = useState(0);
    const [hasMore, setHasMore] = useState(true);

    const isFetchingRef = useRef(false);
    const sentinelRef = useRef(null);

    // Keep url query parameter in sync with state
    useEffect(() => {
        if (selectedDetailId) {
            searchParams.set('detail', selectedDetailId);
        } else {
            searchParams.delete('detail');
        }
        setSearchParams(searchParams, { replace: true });
    }, [selectedDetailId]);

    // Fetch page logic
    const fetchPage = useCallback(async (pageToFetch, isReset = false) => {
        if (isFetchingRef.current) return;
        isFetchingRef.current = true;
        setIsFetching(true);
        setError(null);
        if (pageToFetch === 0) {
            setInitialLoading(true);
        }

        const startTime = Date.now();

        try {
            let res;
            if (activeTab === 'creators') {
                res = await listCreators({
                    page: pageToFetch,
                    size: 10,
                    search: searchQuery
                });
            } else {
                const type = activeTab === 'illustrations' ? 1 : 3;
                res = await listPublishedTemplates({
                    type,
                    search: searchQuery,
                    category: selectedCategory,
                    sortBy,
                    page: pageToFetch,
                    size: 12
                });
            }

            // Enforce minimum delay of 800ms for pageToFetch === 0 (to show skeleton smoothly)
            if (pageToFetch === 0) {
                const duration = Date.now() - startTime;
                if (duration < 800) {
                    await new Promise(resolve => setTimeout(resolve, 800 - duration));
                }
            }

            if (isReset) {
                setItems(res.content || []);
            } else {
                setItems(prev => [...prev, ...(res.content || [])]);
            }

            setPage(res.number);
            setHasMore(!res.last);
            setInitialLoading(false);
        } catch (err) {
            console.error("Failed to fetch page of templates", err);
            setError(t('templates.loadError'));
            setInitialLoading(false);
        } finally {
            isFetchingRef.current = false;
            setIsFetching(false);
        }
    }, [activeTab, searchQuery, selectedCategory, sortBy]);

    // Reset and fetch page 0 when filters change
    useEffect(() => {
        fetchPage(0, true);
    }, [activeTab, searchQuery, selectedCategory, sortBy, fetchPage]);

    // Intersection Observer for infinite scrolling (doom scrolling)
    useEffect(() => {
        const observer = new IntersectionObserver((entries) => {
            const first = entries[0];
            if (first.isIntersecting) {
                if (hasMore && !isFetchingRef.current) {
                    fetchPage(page + 1, false);
                }
            }
        }, { threshold: 0.1 });

        const currentSentinel = sentinelRef.current;
        if (currentSentinel) {
            observer.observe(currentSentinel);
        }

        return () => {
            if (currentSentinel) {
                observer.unobserve(currentSentinel);
            }
        };
    }, [hasMore, page, fetchPage]);

    if (initialLoading) {
        return <SkeletonGrid viewMode={viewMode} />;
    }

    if (error) {
        return (
            <div style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '60px 20px',
                background: '#FFF5F5',
                borderRadius: '12px',
                border: '1px solid #FED7D7',
                textAlign: 'center'
            }}>
                <EyeOff size={36} style={{ color: '#E53E3E', marginBottom: '12px' }} />
                <h4 style={{ margin: '0 0 6px', fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '14px', color: '#C53030' }}>
                    {error}
                </h4>
                <button
                    onClick={() => fetchPage(0, true)}
                    className="mt-2 px-4 py-1.5 bg-[#C53030] text-white text-[12px] font-semibold rounded-lg flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
                >
                    <RefreshCw size={12} />
                    {t('common.tryAgain')}
                </button>
            </div>
        );
    }

    const currentIndex = items.findIndex(item => item.id === selectedDetailId);
    const hasPrev = currentIndex > 0;
    const hasNext = currentIndex < items.length - 1 && currentIndex !== -1;

    const handlePrevTemplate = () => {
        if (hasPrev) {
            setSelectedDetailId(items[currentIndex - 1].id);
        }
    };

    const handleNextTemplate = () => {
        if (hasNext) {
            setSelectedDetailId(items[currentIndex + 1].id);
        }
    };

    if (items.length === 0) {
        return <EmptyResultsState />;
    }

    return (
        <>
            {activeTab === 'illustrations' && (
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: viewMode === 'grid' ? 'repeat(auto-fill, minmax(210px, 1fr))' : '1fr',
                    gap: '16px'
                }}>
                    {items.map(illustration => (
                        <IllustrationCard
                            key={illustration.id}
                            illustration={illustration}
                            viewMode={viewMode}
                            onDoubleClick={() => setSelectedDetailId(illustration.id)}
                        />
                    ))}
                </div>
            )}

            {activeTab === 'posters' && (
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: viewMode === 'grid' ? 'repeat(auto-fill, minmax(210px, 1fr))' : '1fr',
                    gap: '16px'
                }}>
                    {items.map(poster => (
                        <PosterCard
                            key={poster.id}
                            poster={poster}
                            viewMode={viewMode}
                            onDoubleClick={() => setSelectedDetailId(poster.id)}
                        />
                    ))}
                </div>
            )}

            {activeTab === 'creators' && (
                <div style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px'
                }}>
                    {items.map(creator => (
                        <CreatorCard
                            key={creator.id}
                            creator={creator}
                        />
                    ))}
                </div>
            )}

            {/* Skeletons at bottom while fetching next page */}
            {isFetching && (
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: viewMode === 'grid' ? 'repeat(auto-fill, minmax(210px, 1fr))' : '1fr',
                    gap: '16px',
                    marginTop: '16px'
                }}>
                    {[1, 2, 3, 4].map(i => (
                        <div key={`fetching-skeleton-${i}`} style={{
                            height: '196px',
                            borderRadius: dashboard.cardRadius || '12px',
                            background: dashboard.cardPreviewBg || '#F1F5F9',
                            animation: 'pulse 1.5s ease-in-out infinite',
                            opacity: 0.7
                        }} />
                    ))}
                </div>
            )}

            {/* Infinite scroll sentinel observer target */}
            <div ref={sentinelRef} id="templates-sentinel" style={{ height: '10px', width: '100%', marginTop: '24px' }} />

            <TemplateDetailModal
                isOpen={!!selectedDetailId}
                onClose={() => setSelectedDetailId(null)}
                templateId={selectedDetailId}
                activeTab={activeTab}
                onPrev={handlePrevTemplate}
                onNext={handleNextTemplate}
                hasPrev={hasPrev}
                hasNext={hasNext}
            />
            
            <style>{`
                @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }
            `}</style>
        </>
    );
}

function SkeletonGrid({ viewMode }) {
    return (
        <div style={{
            display: 'grid',
            gridTemplateColumns: viewMode === 'grid' ? 'repeat(auto-fill, minmax(210px, 1fr))' : '1fr',
            gap: '16px',
        }}>
            {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
                <div key={i} style={{
                    height: '196px',
                    borderRadius: dashboard.cardRadius || '12px',
                    background: dashboard.cardPreviewBg || '#F1F5F9',
                    animation: 'pulse 1.5s ease-in-out infinite',
                }} />
            ))}
            <style>{`
                @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }
            `}</style>
        </div>
    );
}

function EmptyResultsState() {
    const { t } = useI18n();
    return (
        <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '80px 20px',
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #E2E8F0',
            textAlign: 'center'
        }}>
            <EyeOff size={40} style={{ color: '#94A3B8', marginBottom: '16px' }} />
            <h3 style={{
                margin: '0 0 8px',
                fontFamily: 'Manrope, sans-serif',
                fontWeight: 600,
                fontSize: '16px',
                color: brand.primary
            }}>
                {t('templates.noTemplatesFound')}
            </h3>
            <p style={{
                margin: 0,
                fontFamily: 'Inter, sans-serif',
                fontSize: '13px',
                color: dashboard.sidebarInactiveText,
                maxWidth: '300px',
                lineHeight: 1.5
            }}>
                {t('templates.noTemplatesFoundDescription')}
            </p>
        </div>
    );
}
