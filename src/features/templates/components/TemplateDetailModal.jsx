import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Heart, Share2, ChevronLeft, ChevronRight, CheckCircle2, RefreshCw, AlertCircle } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';
import { getPublishedTemplate, useTemplate, likeTemplate, createSketch } from '@/services';
import { useAuth } from '@/features/auth';
import { useI18n } from '@/features/i18n';

export default function TemplateDetailModal({
    isOpen,
    onClose,
    templateId,
    activeTab, // 'illustrations' | 'posters'
    onCloneSuccess,
    onPrev,
    onNext,
    hasPrev,
    hasNext
}) {
    const isIllustration = activeTab === 'illustrations';

    const navigate = useNavigate();
    const { status } = useAuth();
    const { t } = useI18n();
    const isAnonymous = status === 'anonymous';
    // Defense-in-depth ahead of the server's own 401 (PublishController.useTemplate/
    // likeTemplate) -- redirects to signup rather than letting an anonymous click
    // hit the API at all.
    const goToSignup = (reason) => navigate('/login', {
        state: { mode: 'register', reason, from: `${window.location.pathname}${window.location.search}` },
    });

    const [loading, setLoading] = useState(true);
    const [useLoading, setUseLoading] = useState(false);
    const [liked, setLiked] = useState(false);
    const [likeCount, setLikeCount] = useState(0);
    const [error, setError] = useState(null);
    const [template, setTemplate] = useState(null);
    const [shareTooltip, setShareTooltip] = useState(false);

    // Load template details
    useEffect(() => {
        if (!isOpen || !templateId) return;

        setLoading(true);
        setError(null);
        setLiked(false);

        // Check if this is a mock template ID
        const isMock = String(templateId).startsWith('ill-') || String(templateId).startsWith('post-');

        if (isMock) {
            // Retrieve details from mock templates data
            import('../data/mockTemplates').then((module) => {
                const list = isIllustration ? module.mockIllustrations : module.mockPosters;
                const mockItem = list.find(item => item.id === templateId);
                if (mockItem) {
                    // Normalize mockItem to fit template schema
                    const parsedLikes = mockItem.views ? Math.floor(parseInt(mockItem.views) * 0.05) || 12 : 24;
                    setTemplate({
                        id: mockItem.id,
                        title: mockItem.title,
                        category: isIllustration ? mockItem.category : 'Scientific Poster',
                        layout: isIllustration ? null : (mockItem.layout || 'Landscape'),
                        description: isIllustration
                            ? `This figure template "${mockItem.title}" is assembled using dynamic BioRender assets (icons, lines, shapes and/or text) and is fully editable.`
                            : `To create your poster using this template as a starting point, click "Use Template".`,
                        references: isIllustration
                            ? `Abdulbaqi IM, Darwis Y, Khan NA, Assi RA, Khan AA. Ethosomal nanocarriers: the impact of constituents and formulation techniques on ethosomal properties, in vivo studies, and clinical trials. International journal of nanomedicine. 2016 May 25;2279-304.`
                            : null,
                        acknowledgements: isIllustration
                            ? null
                            : `University of Oslo - Centre of Excellence PRIMA`,
                        thumbnail: mockItem.thumbnail || null,
                        demoUrl: mockItem.thumbnail || null,
                        gradient: mockItem.gradient || null,
                        styleType: mockItem.styleType || null,
                        author: mockItem.author || {
                            name: 'Samara Ona',
                            avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=100&q=80',
                            verified: true
                        },
                        views: mockItem.views || '1.2K',
                        downloads: mockItem.downloads || '120',
                        likes: parsedLikes
                    });
                    setLikeCount(parsedLikes);
                    setLoading(false);
                } else {
                    setError(t('templates.detail.mockNotFound'));
                    setLoading(false);
                }
            }).catch(err => {
                console.error("Failed to load mock details", err);
                setError(t('templates.detail.loadFailed'));
                setLoading(false);
            });
        } else {
            // Load from Backend API
            getPublishedTemplate(templateId)
                .then(res => {
                    setTemplate(res);
                    setLikeCount(res.likes || 0);
                    setLoading(false);
                })
                .catch(err => {
                    console.error("Failed to fetch template details from server", err);
                    setError(err.message || t('templates.detail.couldNotLoad'));
                    setLoading(false);
                });
        }
    }, [isOpen, templateId, activeTab]);

    if (!isOpen) return null;

    const handleLike = async () => {
        if (liked || !template) return;
        if (isAnonymous) { goToSignup('like-template'); return; }

        // If mock template, simulate like
        const isMock = String(template.id).startsWith('ill-') || String(template.id).startsWith('post-');
        if (isMock) {
            setLiked(true);
            setLikeCount(prev => prev + 1);
            return;
        }

        try {
            const res = await likeTemplate(template.id);
            setLiked(true);
            setLikeCount(res.likes || (likeCount + 1));
        } catch (err) {
            console.error("Failed to like template", err);
        }
    };

    const handleShare = () => {
        const shareUrl = `${window.location.origin}/dashboard/templates?tab=${activeTab}&detail=${template.id}`;
        navigator.clipboard.writeText(shareUrl).then(() => {
            setShareTooltip(true);
            setTimeout(() => setShareTooltip(false), 2000);
        });
    };

    const handleUseTemplate = async () => {
        if (!template || useLoading) return;
        if (isAnonymous) { goToSignup('use-template'); return; }
        setUseLoading(true);
        setError(null);

        const isMock = String(template.id).startsWith('ill-') || String(template.id).startsWith('post-');

        try {
            if (isMock) {
                // Fallback: Create empty/new sketch with matching type/name
                const type = isIllustration ? 1 : 3;
                const newSketch = await createSketch(template.title, type);
                
                // Redirect user to the editor page
                const path = isIllustration ? '/illustration' : '/poster';
                window.location.href = `${path}?id=${newSketch.id}`;
            } else {
                // Use Backend API to clone the published scenegraph
                const cloned = await useTemplate(template.id);
                
                // Redirect user to the editor page
                const path = cloned.type === 3 ? '/poster' : '/illustration';
                window.location.href = `${path}?id=${cloned.id}`;
            }
        } catch (err) {
            console.error("Failed to copy template", err);
            setError(err.message || t('templates.detail.copyFailed'));
            setUseLoading(false);
        }
    };

    // Render placeholder graphic if no image is available
    const renderFallbackGraphic = () => {
        if (!template) return null;

        if (!isIllustration) {
            // Poster Grid
            const isDark = template.styleType === 'landscape-1' || template.styleType === 'landscape-2';
            const panelColor = isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(45, 74, 62, 0.08)';
            const headerColor = isDark ? 'rgba(255, 255, 255, 0.3)' : 'rgba(45, 74, 62, 0.15)';

            return (
                <div style={{
                    width: '80%',
                    height: '80%',
                    background: isDark ? brand.primary : '#ffffff',
                    border: '1.5px solid #E2E8F0',
                    borderRadius: '6px',
                    padding: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                    boxShadow: '0 4px 16px rgba(0,0,0,0.06)'
                }}>
                    <div style={{ height: '14%', background: headerColor, borderRadius: '3px' }} />
                    <div style={{ display: 'flex', flex: 1, gap: '8px' }}>
                        <div style={{ flex: 1.2, background: panelColor, borderRadius: '3px' }} />
                        <div style={{ flex: 2, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <div style={{ flex: 1, background: panelColor, borderRadius: '3px' }} />
                            <div style={{ flex: 1, background: panelColor, borderRadius: '3px' }} />
                        </div>
                    </div>
                </div>
            );
        }

        // Illustration graphic
        return (
            <svg viewBox="0 0 120 120" style={{ width: '50%', height: '50%', stroke: '#6B7280', strokeWidth: 1.8, fill: 'none' }}>
                <circle cx="60" cy="40" r="16" stroke="#4F46E5" />
                <line x1="60" y1="56" x2="60" y2="90" stroke="#10B981" />
                <line x1="30" y1="70" x2="90" y2="70" />
                <circle cx="30" cy="70" r="4" fill="#3B82F6" />
                <circle cx="90" cy="70" r="4" fill="#F59E0B" />
                <circle cx="60" cy="90" r="5" fill="#EF4444" />
            </svg>
        );
    };

    return (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[1040px] h-[680px] overflow-hidden flex font-sans border border-gray-150 animate-tabFadeIn">
                
                {/* Left Pane: Preview Area */}
                <div 
                    style={{
                        flex: '1.2',
                        background: '#F8FAF9',
                        borderRight: '1px solid #F1F5F3',
                        position: 'relative',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        overflow: 'hidden',
                        padding: '24px'
                    }}
                >
                    {/* Hover Arrow Left */}
                    {hasPrev && (
                        <button 
                            type="button"
                            onClick={onPrev}
                            className="absolute left-4 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white shadow-md flex items-center justify-center text-gray-400 hover:text-gray-700 hover:shadow-lg transition-all cursor-pointer border border-gray-100 z-10"
                        >
                            <ChevronLeft size={16} />
                        </button>
                    )}

                    {/* Image / Graphic Display */}
                    {loading ? (
                        <div className="flex flex-col items-center gap-3">
                            <RefreshCw size={24} className="text-[#2F8F6A] animate-spin" />
                            <span className="text-[12px] text-gray-400 font-medium">{t('templates.detail.loadingPreview')}</span>
                        </div>
                    ) : template.demoUrl ? (
                        <div style={{
                            width: '90%',
                            height: '90%',
                            background: '#ffffff',
                            borderRadius: '12px',
                            boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '20px'
                        }}>
                            <img
                                src={template.demoUrl}
                                alt={template.title}
                                style={{
                                    width: '100%',
                                    height: '100%',
                                    objectFit: 'contain'
                                }}
                            />
                        </div>
                    ) : template.gradient ? (
                        /* For mock entries that have gradients */
                        <div 
                            style={{ 
                                width: isIllustration ? '300px' : '85%', 
                                height: isIllustration ? '300px' : '75%', 
                                background: template.gradient,
                                borderRadius: '8px',
                                boxShadow: '0 4px 20px rgba(0,0,0,0.1)'
                            }}
                        />
                    ) : (
                        renderFallbackGraphic()
                    )}

                    {/* Hover Arrow Right */}
                    {hasNext && (
                        <button 
                            type="button"
                            onClick={onNext}
                            className="absolute right-4 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white shadow-md flex items-center justify-center text-gray-400 hover:text-gray-700 hover:shadow-lg transition-all cursor-pointer border border-gray-100 z-10"
                        >
                            <ChevronRight size={16} />
                        </button>
                    )}
                </div>

                {/* Right Pane: Info & Action Details */}
                <div className="flex-1 flex flex-col h-full bg-white relative">
                    
                    {/* Close Button top-right */}
                    <button 
                        onClick={onClose}
                        className="absolute right-5 top-5 text-gray-400 hover:text-gray-600 transition-colors w-8 h-8 rounded-full flex items-center justify-center hover:bg-gray-50 cursor-pointer"
                    >
                        <X size={18} />
                    </button>

                    {/* Scrollable details wrapper */}
                    <div className="flex-1 p-8 overflow-y-auto flex flex-col gap-6" style={{ maxHeight: 'calc(100% - 80px)' }}>
                        {loading ? (
                            <div className="flex flex-col gap-4 mt-8">
                                <div className="h-6 bg-gray-100 rounded-md w-3/4 animate-pulse" />
                                <div className="h-4 bg-gray-100 rounded-md w-1/4 animate-pulse" />
                                <div className="h-20 bg-gray-100 rounded-md w-full animate-pulse mt-4" />
                            </div>
                        ) : (
                            <>
                                {/* Category Chip */}
                                <div>
                                    <span style={{
                                        fontSize: '11px',
                                        fontWeight: 600,
                                        padding: '4px 10px',
                                        borderRadius: '12px',
                                        background: 'rgba(47, 143, 106, 0.08)',
                                        color: '#2F8F6A',
                                    }}>
                                        {template.category}
                                    </span>
                                </div>

                                {/* Title */}
                                <h2 className="font-semibold text-[20px] text-gray-900 leading-snug pr-8" style={{ fontFamily: 'Manrope, sans-serif' }}>
                                    {template.title}
                                </h2>

                                {/* Author Section (Illustration only as seen in illustration_details.png) */}
                                {isIllustration && template.author && (
                                    <div className="flex items-center gap-2.5">
                                        <img 
                                            src={template.author.avatar || "/vite.svg"} 
                                            alt={template.author.name}
                                            className="w-7 h-7 rounded-full object-cover border border-gray-100 shadow-sm"
                                        />
                                        <span className="text-[13px] font-semibold text-gray-700 flex items-center gap-1">
                                            {template.author.name}
                                            {template.author.verified && (
                                                <CheckCircle2 size={12} className="text-[#2F8F6A] fill-[#2F8F6A]/10" />
                                            )}
                                        </span>
                                    </div>
                                )}

                                {/* Action Buttons Row */}
                                <div className="flex items-center gap-2.5 border-b border-gray-100 pb-5">
                                    <button className="px-4 py-2 border border-gray-200 bg-white text-gray-600 rounded-lg text-[13px] font-semibold hover:bg-gray-50 transition-colors cursor-pointer">
                                        {t('templates.detail.viewDetails')}
                                    </button>
                                    
                                    <button 
                                        onClick={handleLike}
                                        className={`px-4 py-2 border rounded-lg text-[13px] font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                                            liked 
                                                ? 'bg-red-50 border-red-200 text-red-500' 
                                                : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                                        }`}
                                    >
                                        <Heart size={14} className={liked ? "fill-red-500 stroke-red-500" : ""} />
                                        <span>{likeCount}</span>
                                    </button>

                                    <div className="relative">
                                        <button 
                                            onClick={handleShare}
                                            className="px-4 py-2 border border-gray-200 bg-white text-gray-600 rounded-lg text-[13px] font-semibold hover:bg-gray-50 transition-colors flex items-center gap-1.5 cursor-pointer"
                                        >
                                            <Share2 size={13} />
                                            <span>{t('common.share')}</span>
                                        </button>
                                        {shareTooltip && (
                                            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1 bg-gray-800 text-white text-[10px] rounded shadow-md whitespace-nowrap animate-tabFadeIn">
                                                {t('templates.detail.linkCopied')}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Customization Banner (Poster only as seen in Poster_Details.png) */}
                                {!isIllustration && (
                                    <div className="bg-[#FFF9EC] border border-[#FBE3B5] rounded-xl p-3.5 flex items-start gap-2.5">
                                        <span className="text-[16px] leading-none flex-shrink-0 mt-0.5">👋</span>
                                        <div className="text-[12px] text-gray-700 leading-normal font-medium">
                                            {t('templates.detail.customizationBanner')}
                                        </div>
                                    </div>
                                )}

                                {/* Errors Notification */}
                                {error && (
                                    <div className="bg-red-50 border border-red-150 rounded-xl p-3 flex items-start gap-2.5">
                                        <AlertCircle size={15} className="text-red-500 mt-0.5 flex-shrink-0" />
                                        <span className="text-[12px] text-red-600 font-medium leading-normal">{error}</span>
                                    </div>
                                )}

                                {/* Metadata fields */}
                                <div className="flex flex-col gap-4 mt-1">
                                    {/* Description */}
                                    <div className="flex flex-col gap-1.5">
                                        <h4 className="text-[13px] font-bold text-gray-850">{t('verify.description')}</h4>
                                        <p className="text-[13px] text-gray-600 leading-relaxed margin-0">
                                            {template.description || t('templates.detail.noDescription')}
                                        </p>
                                    </div>

                                    {/* Acknowledgements (Poster) */}
                                    {!isIllustration && template.acknowledgements && (
                                        <div className="flex flex-col gap-1.5">
                                            <h4 className="text-[13px] font-bold text-gray-850">{t('verify.acknowledgements')}</h4>
                                            <p className="text-[13px] text-gray-600 leading-relaxed margin-0">
                                                {template.acknowledgements}
                                            </p>
                                        </div>
                                    )}

                                    {/* References (Illustration) */}
                                    {isIllustration && template.references && (
                                        <div className="flex flex-col gap-1.5">
                                            <h4 className="text-[13px] font-bold text-gray-850">{t('verify.references')}</h4>
                                            <p className="text-[12px] text-gray-500 leading-relaxed margin-0 italic">
                                                {template.references}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </>
                        )}
                    </div>

                    {/* Bottom Action Footer with "Use template" Button */}
                    <div className="border-t border-gray-100 p-5 bg-gray-50/50 flex items-center justify-center">
                        <button
                            disabled={loading || useLoading}
                            onClick={handleUseTemplate}
                            className="w-full max-w-[360px] py-3 text-white rounded-xl text-[14px] font-bold flex items-center justify-center gap-2 hover:opacity-95 transition-opacity disabled:opacity-50 cursor-pointer shadow-md"
                            style={{ background: '#1E3D2F' }}
                        >
                            {useLoading ? (
                                <>
                                    <RefreshCw size={15} className="animate-spin" />
                                    <span>{t('templates.detail.duplicating')}</span>
                                </>
                            ) : (
                                <span>{t('templates.detail.useTemplate')}</span>
                            )}
                        </button>
                    </div>

                </div>
            </div>
        </div>
    );
}
