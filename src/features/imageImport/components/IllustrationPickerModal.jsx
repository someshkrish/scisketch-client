import { useState } from 'react';
import { Presentation } from 'lucide-react';
import { useI18n } from '@/features/i18n';
import { Pagination, CustomDropdown } from '@/components/ui';
import { listImportIllustrations, importErrorKey } from '@/services';
import usePagedList from '../hooks/usePagedList';
import useDebouncedValue from '../hooks/useDebouncedValue';
import PickerModal, { PickerButton } from './PickerModal';
import ThumbCard, { Badge } from './ThumbCard';

const PAGE_SIZE = 8;

/**
 * Step 1 of "From illustration": a paginated list of the illustrations the user owns (Mine) or that
 * are shared with them (Shared). Picking one calls `onPick(illustration)`; the slide popup opens next.
 */
export default function IllustrationPickerModal({ onClose, onPick }) {
    const { t } = useI18n();
    const [scope, setScope] = useState('mine');
    const [search, setSearch] = useState('');
    const [sort, setSort] = useState('updatedAt:desc');
    const q = useDebouncedValue(search.trim());
    const [sortField, sortDir] = sort.split(':');

    const list = usePagedList(
        (page) => listImportIllustrations({ scope, search: q, page, size: PAGE_SIZE, sort: sortField, dir: sortDir }),
        [scope, q, sort],
    );

    return (
        <PickerModal
            title={t('imageImport.illustrations.title')}
            onClose={onClose}
            closeLabel={t('common.close')}
            tabs={[
                { id: 'mine', label: t('imageImport.tab.mine') },
                { id: 'shared', label: t('imageImport.tab.shared') },
            ]}
            activeTab={scope}
            onTabChange={setScope}
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder={t('imageImport.illustrations.search')}
            toolbarExtra={
                <div className="w-44">
                    <CustomDropdown
                        options={[
                            { value: 'updatedAt:desc', label: t('imageImport.sort.recent') },
                            { value: 'name:asc', label: t('imageImport.sort.name') },
                        ]}
                        value={sort}
                        onChange={setSort}
                    />
                </div>
            }
            pager={
                <Pagination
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
                    <span>{t('imageImport.illustrations.hint')}</span>
                    <PickerButton onClick={onClose}>{t('common.cancel')}</PickerButton>
                </>
            }
        >
            {list.error ? (
                <ListMessage
                    text={t(importErrorKey(list.error))}
                    action={<PickerButton onClick={list.reload}>{t('imageImport.retry')}</PickerButton>}
                />
            ) : list.loading && list.items.length === 0 ? (
                <GridSkeleton count={PAGE_SIZE} columns={4} />
            ) : list.items.length === 0 ? (
                <ListMessage text={scope === 'shared' ? t('imageImport.illustrations.emptyShared') : t('imageImport.illustrations.emptyMine')} />
            ) : (
                <div className={`grid grid-cols-2 gap-3 px-[18px] pb-3 pt-1.5 sm:grid-cols-4 ${list.loading ? 'opacity-60' : ''}`}>
                    {list.items.map((ill) => (
                        <ThumbCard
                            key={ill.id}
                            imageUrl={ill.thumbnailUrl}
                            placeholder={<Presentation size={26} className="text-gray-300" />}
                            title={ill.name}
                            badge={scope === 'shared' ? <Badge>{t('imageImport.badge.sharedView', { permission: permissionLabel(t, ill.permission) })}</Badge> : null}
                            subtitle={scope === 'shared' && ill.owner ? t('imageImport.byOwner', { name: ill.owner.name }) : t('imageImport.slidesCount', { count: ill.slideCount })}
                            chip={t('imageImport.slidesCount', { count: ill.slideCount })}
                            onClick={() => onPick(ill)}
                        />
                    ))}
                </div>
            )}
        </PickerModal>
    );
}

export function permissionLabel(t, permission) {
    return permission === 'EDIT' ? t('imageImport.permission.edit') : t('imageImport.permission.view');
}

export function GridSkeleton({ count = 8, columns = 4 }) {
    return (
        <div className={`grid grid-cols-2 gap-3 px-[18px] pb-3 pt-1.5 ${columns === 4 ? 'sm:grid-cols-4' : columns === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`} aria-hidden="true">
            {Array.from({ length: count }).map((_, i) => (
                <div key={i} className="h-[132px] animate-pulse rounded-[10px] border border-[#D1D5D0] bg-[#EFF1E9]" />
            ))}
        </div>
    );
}

export function ListMessage({ text, action }) {
    return (
        <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-3 px-6 text-center text-sm text-gray-500">
            <span>{text}</span>
            {action}
        </div>
    );
}
