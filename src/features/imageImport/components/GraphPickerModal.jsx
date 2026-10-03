import { useRef, useState } from 'react';
import { BarChart3, ImagePlus, Upload } from 'lucide-react';
import { useI18n } from '@/features/i18n';
import { Pagination, CustomDropdown } from '@/components/ui';
import { listImportGraphs, listUploadsPage, importErrorKey } from '@/services';
import usePagedList from '../hooks/usePagedList';
import useDebouncedValue from '../hooks/useDebouncedValue';
import PickerModal, { PickerButton } from './PickerModal';
import ThumbCard, { Badge } from './ThumbCard';
import { GridSkeleton, ListMessage, permissionLabel } from './IllustrationPickerModal';

const PAGE_SIZE = 12;
const ACCEPT = 'image/png,image/jpeg,image/webp,image/svg+xml';

/**
 * "From graph": a paginated grid of the graphs the user owns (Mine), that are shared with them
 * (Shared), or of their own uploaded images (Uploads, e.g. a graph PNG made elsewhere).
 *
 *  - picking a graph calls `onPickGraph(graph)`  (the resolution step follows)
 *  - picking an upload calls `onPickUpload(upload)`  (already the user's own file: placed directly)
 *  - "Upload from device" calls `onUploadFile(file)`
 */
export default function GraphPickerModal({ onClose, onPickGraph, onPickUpload, onUploadFile, busyId = null }) {
    const { t } = useI18n();
    const [tab, setTab] = useState('mine');
    const [search, setSearch] = useState('');
    const [sort, setSort] = useState('updatedAt:desc');
    const q = useDebouncedValue(search.trim());
    const [sortField, sortDir] = sort.split(':');
    const fileInput = useRef(null);
    const isUploads = tab === 'uploads';

    const list = usePagedList(
        (page) => (isUploads
            ? listUploadsPage({ page, size: PAGE_SIZE, search: q })
            : listImportGraphs({ scope: tab, search: q, page, size: PAGE_SIZE, sort: sortField, dir: sortDir })),
        [tab, q, sort],
    );

    return (
        <PickerModal
            title={t('imageImport.graphs.title')}
            onClose={onClose}
            closeLabel={t('common.close')}
            tabs={[
                { id: 'mine', label: t('imageImport.graphs.tabMine') },
                { id: 'shared', label: t('imageImport.tab.shared') },
                { id: 'uploads', label: t('imageImport.graphs.tabUploads') },
            ]}
            activeTab={tab}
            onTabChange={setTab}
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder={t('imageImport.graphs.search')}
            toolbarExtra={isUploads ? null : (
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
            )}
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
                    <span>{t('imageImport.graphs.hint')}</span>
                    <span className="flex gap-2">
                        <input
                            ref={fileInput}
                            type="file"
                            accept={ACCEPT}
                            className="hidden"
                            onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (file) onUploadFile(file);
                            }}
                        />
                        <PickerButton onClick={() => fileInput.current?.click()}><Upload size={14} />{t('imageImport.uploadFromDevice')}</PickerButton>
                        <PickerButton onClick={onClose}>{t('common.cancel')}</PickerButton>
                    </span>
                </>
            }
        >
            {list.error ? (
                <ListMessage text={t(importErrorKey(list.error))} action={<PickerButton onClick={list.reload}>{t('imageImport.retry')}</PickerButton>} />
            ) : list.loading && list.items.length === 0 ? (
                <GridSkeleton count={PAGE_SIZE} columns={4} />
            ) : list.items.length === 0 ? (
                <ListMessage text={isUploads ? t('imageImport.graphs.emptyUploads') : tab === 'shared' ? t('imageImport.graphs.emptyShared') : t('imageImport.graphs.emptyMine')} />
            ) : (
                <div className={`grid grid-cols-2 gap-3 px-[18px] pb-3 pt-1.5 sm:grid-cols-4 ${list.loading ? 'opacity-60' : ''}`}>
                    {list.items.map((item) => isUploads ? (
                        <ThumbCard
                            key={item.fileId}
                            imageUrl={`/api/s3/download/${item.fileId}`}
                            placeholder={<ImagePlus size={22} className="text-gray-300" />}
                            title={item.name}
                            subtitle={item.sizeMb ? `${item.sizeMb < 1 ? Math.max(1, Math.round(item.sizeMb * 1024)) + ' KB' : item.sizeMb.toFixed(1) + ' MB'}` : ''}
                            loading={busyId === item.fileId}
                            disabled={!!busyId}
                            onClick={() => onPickUpload(item)}
                        />
                    ) : (
                        <ThumbCard
                            key={item.id}
                            imageUrl={item.imageUrl}
                            placeholder={<BarChart3 size={24} className="text-gray-300" />}
                            title={item.name}
                            badge={tab === 'shared' ? <Badge>{t('imageImport.badge.sharedView', { permission: permissionLabel(t, item.permission) })}</Badge> : null}
                            subtitle={[item.type, item.datasetName].filter(Boolean).join(' · ')}
                            loading={busyId === item.id}
                            disabled={!!busyId}
                            onClick={() => onPickGraph(item)}
                        />
                    ))}
                </div>
            )}
        </PickerModal>
    );
}
