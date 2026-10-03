import { useEffect, useState } from 'react';
import { Presentation } from 'lucide-react';
import { useI18n } from '@/features/i18n';
import { Pagination } from '@/components/ui';
import { listImportSlides, importErrorKey } from '@/services';
import usePagedList from '../hooks/usePagedList';
import PickerModal, { PickerButton } from './PickerModal';
import ThumbCard from './ThumbCard';
import { GridSkeleton, ListMessage } from './IllustrationPickerModal';

const PAGE_SIZE = 6;
const POLL_MS = 3000;
const MAX_POLLS = 20;   // about a minute; after that the placeholders stay and the user can still pick a slide

/**
 * Step 2 of "From illustration": the slides of the chosen illustration, six to a page, each as a low
 * resolution preview. A slide whose preview is not rendered yet shows a placeholder and the list is
 * re-read every few seconds (a bounded number of times) so previews appear as they finish.
 * Choosing a slide calls `onPick(slide)`; the resolution step opens next.
 */
export default function SlidePickerPopup({ illustration, onClose, onBack, onPick }) {
    const { t } = useI18n();
    const [selected, setSelected] = useState(null);
    const [polls, setPolls] = useState(0);

    const list = usePagedList(
        (page) => listImportSlides(illustration.id, { page, size: PAGE_SIZE }),
        [illustration.id],
    );

    // Selection belongs to one page of results; clear it when the page changes.
    useEffect(() => { setSelected(null); setPolls(0); }, [list.page, illustration.id]);

    const anyPending = list.items.some((s) => s.status === 'PENDING' && !s.imageUrl);
    useEffect(() => {
        if (!anyPending || list.loading || polls >= MAX_POLLS) return undefined;
        const handle = setTimeout(() => { setPolls((n) => n + 1); list.reload(); }, POLL_MS);
        return () => clearTimeout(handle);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [anyPending, list.loading, polls, list.items]);

    return (
        <PickerModal
            stacked
            width="min(720px, 94vw)"
            height="min(520px, 90vh)"
            title={
                <>
                    {illustration.name}
                    <span className="ml-2 text-[12.5px] font-normal text-gray-500">{t('imageImport.slidesCount', { count: illustration.slideCount })}</span>
                </>
            }
            onBack={onBack}
            onClose={onClose}
            closeLabel={t('common.close')}
            pager={
                <Pagination
                    compact
                    page={list.page}
                    totalPages={list.totalPages}
                    totalElements={list.totalElements}
                    pageSize={PAGE_SIZE}
                    onPageChange={list.setPage}
                    disabled={list.loading}
                />
            }
            footer={
                <>
                    <span>{t('imageImport.slides.hint')}</span>
                    <span className="flex gap-2">
                        <PickerButton onClick={onBack}>{t('common.back')}</PickerButton>
                        <PickerButton primary disabled={!selected} onClick={() => onPick(selected)}>{t('imageImport.slides.choose')}</PickerButton>
                    </span>
                </>
            }
        >
            {list.error ? (
                <ListMessage text={t(importErrorKey(list.error))} action={<PickerButton onClick={list.reload}>{t('imageImport.retry')}</PickerButton>} />
            ) : list.loading && list.items.length === 0 ? (
                <GridSkeleton count={PAGE_SIZE} columns={3} />
            ) : list.items.length === 0 ? (
                <ListMessage text={t('imageImport.slides.empty')} />
            ) : (
                <div className="grid grid-cols-2 gap-3.5 px-[18px] pb-3 pt-3.5 sm:grid-cols-3">
                    {list.items.map((slide) => (
                        <ThumbCard
                            key={slide.slideId}
                            imageUrl={slide.imageUrl}
                            imageHeight={96}
                            placeholder={<Presentation size={26} className="text-gray-300" />}
                            title={slide.name}
                            subtitle={
                                slide.status === 'FAILED' ? t('imageImport.slides.previewFailed')
                                    : slide.imageUrl ? (slide.width && slide.height ? `${slide.width} × ${slide.height}` : '')
                                        : t('imageImport.slides.previewPending')
                            }
                            selected={selected?.slideId === slide.slideId}
                            onClick={() => setSelected(slide)}
                            onDoubleClick={() => onPick(slide)}
                        />
                    ))}
                </div>
            )}
        </PickerModal>
    );
}
