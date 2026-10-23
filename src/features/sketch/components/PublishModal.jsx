import { useState, useEffect } from 'react';
import { X, Globe, RefreshCw, AlertCircle, Check } from 'lucide-react';
import FinalRevisionBanner from '../revisions/FinalRevisionBanner';
import { getSketchPublications, publishSketch, listPredefinedCategories, fetchSketchMeta } from '@/services';
import { brand } from '@/theme/colors';
import CustomDropdown from '@/components/ui/CustomDropdown';
import MessageBox from '@/components/ui/MessageBox';
import { useI18n } from '@/features/i18n';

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

// Reuses TemplatesHeader's already-translated templates.category.*/templates.layout.* keys --
// same fixed category set, same English values used as the backend filter/publish value.
// listPredefinedCategories() can return admin-added categories outside this set; those render
// untranslated (the raw value) rather than crash, same tradeoff as everywhere else user/admin
// data feeds a label.
const CATEGORY_LABEL_KEY_BY_VALUE = {
    'AI & Drug Discovery': 'templates.category.aiDrugDiscovery',
    'Top Disease Mechanisms': 'templates.category.topDiseaseMechanisms',
    'Activity Sheets': 'templates.category.activitySheets',
    'Agriculture & Plants': 'templates.category.agriculturePlants',
    'Anatomy & Clinical': 'templates.category.anatomyClinical',
    'Cancer': 'templates.category.cancer',
    'Chemistry': 'templates.category.chemistry',
    'E-Cards': 'templates.category.eCards',
    'Ecology': 'templates.category.ecology',
};

export default function PublishModal({
    isOpen,
    onClose,
    sketchId,
    mode = 'illustration',
    sketchName,
    finalRevisionName,
    activeSlideIndex = 0
}) {
    const { t } = useI18n();
    const isIllustration = mode === 'illustration';

    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(false);

    // Publication history
    const [history, setHistory] = useState(null);
    const [publishType, setPublishType] = useState('new'); // 'new' | 'republish'
    const [existingId, setExistingId] = useState(null);

    // Fields
    const [description, setDescription] = useState('');
    const [references, setReferences] = useState('');
    const [acknowledgements, setAcknowledgements] = useState('');
    const [category, setCategory] = useState(isIllustration ? 'AI & Drug Discovery' : 'Landscape');
    const [illustrationCategories, setIllustrationCategories] = useState(ILLUSTRATION_CATEGORIES);
    
    // Slides metadata
    const [slides, setSlides] = useState([]);
    const [selectedSlideId, setSelectedSlideId] = useState(null);

    useEffect(() => {
        if (!isOpen) return;

        // Reset states
        setLoading(true);
        setSubmitting(false);
        setError(null);
        setSuccess(false);
        setDescription('');
        setReferences('');
        setAcknowledgements('');
        setCategory(isIllustration ? 'AI & Drug Discovery' : 'Landscape');
        setPublishType('new');
        setExistingId(null);
        setSlides([]);
        setSelectedSlideId(null);

        // Fetch history, categories, and sketch meta concurrently
        Promise.all([
            getSketchPublications(sketchId),
            isIllustration ? listPredefinedCategories().catch(() => null) : Promise.resolve(null),
            isIllustration ? fetchSketchMeta(sketchId).catch(() => null) : Promise.resolve(null)
        ])
            .then(([res, cats, sketchMeta]) => {
                if (cats && cats.length > 0) {
                    setIllustrationCategories(cats);
                }

                let loadedSlides = [];
                if (isIllustration && sketchMeta && Array.isArray(sketchMeta.slides)) {
                    loadedSlides = sketchMeta.slides;
                    setSlides(loadedSlides);
                }

                setHistory(res);
                const defaultCat = (cats && cats.length > 0) ? cats[0] : 'AI & Drug Discovery';

                if (res.isPublished && res.publications.length > 0) {
                    // Pre-populate with the latest publication details
                    const latest = res.publications[0];
                    setPublishType('republish');
                    setExistingId(latest.publishedSketchId);
                    setDescription(latest.description || '');
                    setReferences(latest.references || '');
                    setAcknowledgements(latest.acknowledgements || '');
                    setCategory(latest.category || (isIllustration ? defaultCat : 'Landscape'));
                    
                    if (isIllustration) {
                        const matchingSlide = loadedSlides.find(s => s.slideId === latest.slideId);
                        if (matchingSlide) {
                            setSelectedSlideId(matchingSlide.slideId);
                        } else if (loadedSlides.length > 0) {
                            setSelectedSlideId(loadedSlides[0].slideId);
                        }
                    }
                } else {
                    setCategory(isIllustration ? defaultCat : 'Landscape');
                    if (isIllustration && loadedSlides.length > 0) {
                        const indexToUse = Math.min(Math.max(0, activeSlideIndex), loadedSlides.length - 1);
                        setSelectedSlideId(loadedSlides[indexToUse].slideId);
                    }
                }
                setLoading(false);
            })
            .catch(err => {
                console.error("Failed to load publication status or categories", err);
                setLoading(false);
            });
    }, [isOpen, sketchId, isIllustration, activeSlideIndex]);

    if (!isOpen) return null;

    const handlePublish = async (e) => {
        e.preventDefault();
        if (!description.trim()) {
            setError(t('publish.template.descriptionRequired'));
            return;
        }

        setSubmitting(true);
        setError(null);

        // Find index of chosen slideId for backward compatibility
        const displaySlides = slides.length > 0 ? slides : [{ slideId: 'slide-default', slideName: 'Slide 1' }];
        const selectedIndex = displaySlides.findIndex(s => s.slideId === selectedSlideId);
        const displayIndex = selectedIndex !== -1 ? selectedIndex : 0;

        const payload = {
            sketchId,
            description,
            references: isIllustration ? references : null,
            acknowledgements: !isIllustration ? acknowledgements : null,
            activeSlideIndex: isIllustration ? displayIndex : null,
            slideId: isIllustration ? selectedSlideId : null,
            publishType,
            existingPublishedSketchId: publishType === 'republish' ? existingId : null,
            category
        };

        try {
            await publishSketch(payload);
            setSuccess(true);
            setSubmitting(false);
        } catch (err) {
            setError(err.message
                ? t('publish.template.failedWithReason', { reason: err.message })
                : t('publish.template.genericError'));
            setSubmitting(false);
        }
    };

    const handlePublishTypeChange = (type) => {
        setPublishType(type);
        if (type === 'new') {
            setDescription('');
            setReferences('');
            setAcknowledgements('');
            setCategory(isIllustration ? 'AI & Drug Discovery' : 'Landscape');
        } else if (history && history.publications.length > 0) {
            const latest = history.publications[0];
            setDescription(latest.description || '');
            setReferences(latest.references || '');
            setAcknowledgements(latest.acknowledgements || '');
            setCategory(latest.category || (isIllustration ? 'AI & Drug Discovery' : 'Landscape'));
        }
    };

    const displaySlides = slides.length > 0 ? slides : [{ slideId: 'slide-default', slideName: 'Slide 1' }];
    const selectedSlideObj = displaySlides.find(s => s.slideId === selectedSlideId) || displaySlides[0];

    // Format options for CustomDropdown
    const categoryDropdownOptions = illustrationCategories.map(cat => ({
        value: cat,
        label: CATEGORY_LABEL_KEY_BY_VALUE[cat] ? t(CATEGORY_LABEL_KEY_BY_VALUE[cat]) : cat,
    }));
    const slideDropdownOptions = displaySlides.map(slide => ({
        value: slide.slideId,
        label: slide.slideName
    }));

    return (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-[480px] overflow-hidden flex flex-col font-sans border border-gray-100 animate-tabFadeIn">
                {/* Modal Header */}
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 bg-gray-50/50">
                    <div className="flex items-center gap-2">
                        <Globe size={18} className="text-[#2F8F6A]" />
                        <h3 className="font-semibold text-[15px] text-gray-800">{t('publish.template.title')}</h3>
                    </div>
                    <button
                        onClick={onClose}
                        className="text-gray-400 hover:text-gray-600 transition-colors"
                        disabled={submitting}
                    >
                        <X size={18} />
                    </button>
                </div>

                {loading ? (
                    /* Loading State */
                    <div className="flex flex-col items-center justify-center py-16 gap-3">
                        <RefreshCw size={24} className="text-[#2F8F6A] animate-spin" />
                        <span className="text-[13px] text-gray-500 font-medium">{t('publish.template.checkingStatus')}</span>
                    </div>
                ) : success ? (
                    /* Success State */
                    <div className="p-5">
                        <MessageBox
                            visible
                            mode="inline"
                            type="success"
                            title={t('publish.template.publishedTitle')}
                            message={publishType === 'republish'
                                ? t('publish.template.republishSuccess')
                                : t('publish.template.newSuccess')}
                            closable={false}
                            actions={[{ label: t('common.close'), variant: 'primary', closeOnClick: false, onClick: onClose }]}
                        />
                    </div>
                ) : (
                    /* Form View */
                    <form onSubmit={handlePublish} className="flex flex-col flex-1">
                        <div className="p-5 flex flex-col gap-4 max-h-[380px] overflow-y-auto custom-scrollbar">
                            {/* A final revision, if the owner chose one, is what gets published */}
                            {isIllustration && <FinalRevisionBanner kind="publish" name={finalRevisionName} />}

                            {/* Existing Publication Banner */}
                            {history?.isPublished && (
                                <div className="bg-[#FFF9EC] border border-[#FBE3B5] rounded-lg p-3.5 flex flex-col gap-2">
                                    <div className="flex items-start gap-2">
                                        <AlertCircle size={16} className="text-[#D97706] mt-0.5 flex-shrink-0" />
                                        <div className="text-[12px] text-gray-700 leading-normal">
                                            {t('publish.template.alreadyPublished')}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-4 mt-1 border-t border-[#FBE3B5]/50 pt-2 pl-6">
                                        <label className="flex items-center gap-2 cursor-pointer text-[12px] text-gray-700 font-medium">
                                            <input
                                                type="radio"
                                                name="publishType"
                                                checked={publishType === 'republish'}
                                                onChange={() => handlePublishTypeChange('republish')}
                                                className="accent-[#2F8F6A]"
                                            />
                                            <span>{t('publish.template.republishExisting')}</span>
                                        </label>
                                        <label className="flex items-center gap-2 cursor-pointer text-[12px] text-gray-700 font-medium">
                                            <input
                                                type="radio"
                                                name="publishType"
                                                checked={publishType === 'new'}
                                                onChange={() => handlePublishTypeChange('new')}
                                                className="accent-[#2F8F6A]"
                                            />
                                            <span>{t('publish.template.publishAsNew')}</span>
                                        </label>
                                    </div>
                                </div>
                            )}

                            {error && (
                                <MessageBox
                                    visible
                                    mode="inline"
                                    type="error"
                                    title={t('publish.template.failedTitle')}
                                    message={error}
                                    onClose={() => setError(null)}
                                />
                            )}

                            {/* Scope Warning Info Box */}
                            <div className="bg-blue-50/70 border border-blue-100/50 rounded-lg p-3 text-[12px] text-blue-700 leading-normal font-medium flex items-center gap-2">
                                <Globe size={15} className="text-blue-500 flex-shrink-0" />
                                <span>
                                    {isIllustration
                                        ? t('publish.template.scopeIllustration', { slideName: selectedSlideObj?.slideName || t('publish.template.defaultSlideName') })
                                        : t('publish.template.scopePoster')}
                                </span>
                            </div>

                            {/* Description Field */}
                            <div className="flex flex-col gap-1.5">
                                <label className="text-[12px] font-semibold text-gray-700">{t('publish.template.descriptionLabel')}</label>
                                <textarea
                                    required
                                    rows={3}
                                    value={description}
                                    onChange={e => setDescription(e.target.value)}
                                    placeholder={t('publish.template.descriptionPlaceholder')}
                                    className="border border-gray-200 rounded-lg px-3 py-2 text-[13px] text-gray-800 placeholder-gray-400 outline-none focus:border-[#2F8F6A] transition-colors resize-none font-sans"
                                />
                            </div>

                            {/* Category/Layout Selection Dropdown (Illustrations only) */}
                            {isIllustration && (
                                <div className="flex flex-col gap-1.5">
                                    <label className="text-[12px] font-semibold text-gray-700">
                                        {t('publish.template.categoryLabel')}
                                    </label>
                                    <CustomDropdown
                                        value={category}
                                        onChange={setCategory}
                                        options={categoryDropdownOptions}
                                        buttonClassName="border border-gray-200 bg-white rounded-lg px-3 py-2 text-[13px] text-gray-800 outline-none hover:border-gray-300 focus:border-[#2F8F6A] transition-colors font-sans w-full h-[38px] flex items-center justify-between"
                                        menuWidth={440}
                                    />
                                </div>
                            )}

                            {/* Slide Selection (Illustrations only) */}
                            {isIllustration && (
                                <div className="flex flex-col gap-1.5">
                                    <label className="text-[12px] font-semibold text-gray-700">
                                        {t('publish.template.slideLabel')}
                                    </label>
                                    <CustomDropdown
                                        value={selectedSlideId || ''}
                                        onChange={setSelectedSlideId}
                                        options={slideDropdownOptions}
                                        buttonClassName="border border-gray-200 bg-white rounded-lg px-3 py-2 text-[13px] text-gray-800 outline-none hover:border-gray-300 focus:border-[#2F8F6A] transition-colors font-sans w-full h-[38px] flex items-center justify-between"
                                        menuWidth={440}
                                    />
                                </div>
                            )}

                            {/* Illustration References Field */}
                            {isIllustration && (
                                <div className="flex flex-col gap-1.5">
                                    <label className="text-[12px] font-semibold text-gray-700">{t('publish.template.referencesLabel')}</label>
                                    <textarea
                                        rows={2}
                                        value={references}
                                        onChange={e => setReferences(e.target.value)}
                                        placeholder={t('publish.template.referencesPlaceholder')}
                                        className="border border-gray-200 rounded-lg px-3 py-2 text-[13px] text-gray-800 placeholder-gray-400 outline-none focus:border-[#2F8F6A] transition-colors resize-none font-sans"
                                    />
                                </div>
                            )}

                            {/* Poster Acknowledgements Field */}
                            {!isIllustration && (
                                <div className="flex flex-col gap-1.5">
                                    <label className="text-[12px] font-semibold text-gray-700">{t('publish.template.acknowledgementsLabel')}</label>
                                    <textarea
                                        rows={2}
                                        value={acknowledgements}
                                        onChange={e => setAcknowledgements(e.target.value)}
                                        placeholder={t('publish.template.acknowledgementsPlaceholder')}
                                        className="border border-gray-200 rounded-lg px-3 py-2 text-[13px] text-gray-800 placeholder-gray-400 outline-none focus:border-[#2F8F6A] transition-colors resize-none font-sans"
                                    />
                                </div>
                            )}
                        </div>

                        {/* Footer */}
                        <div className="border-t border-gray-100 px-5 py-3.5 bg-gray-50/50 flex items-center justify-end gap-2.5">
                            <button
                                type="button"
                                onClick={onClose}
                                className="px-4 py-2 border border-gray-200 bg-white text-gray-600 rounded-lg text-[13px] font-semibold hover:bg-gray-50 transition-colors"
                                disabled={submitting}
                            >
                                {t('common.cancel')}
                            </button>
                            <button
                                type="submit"
                                className="px-5 py-2 text-white rounded-lg text-[13px] font-semibold flex items-center gap-1.5 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
                                style={{ background: brand.primary }}
                                disabled={submitting}
                            >
                                {submitting && <RefreshCw size={14} className="animate-spin" />}
                                {t('publish.template.submit')}
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
}
