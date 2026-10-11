import { useState, useEffect } from 'react';
import { X, Search, Folder, ChevronDown, ChevronRight, PenTool, Image, RefreshCw } from 'lucide-react';
import { listFolders, listSketches } from '@/services';
import { MessageBox } from '@/components/ui';
import { useI18n } from '@/features/i18n';
import { brand } from '@/theme/colors';

export default function SubmitTemplateSelectorModal({
    isOpen,
    onClose,
    onSelectFile
}) {
    const { t } = useI18n();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [folders, setFolders] = useState([]);
    const [sketches, setSketches] = useState([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedSketchId, setSelectedSketchId] = useState(null);
    const [expandedFolders, setExpandedFolders] = useState({ 'common-files': true });

    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        if (!isOpen) return;

        setLoading(true);
        setError(null);
        setSelectedSketchId(null);

        Promise.all([
            listFolders(),
            listSketches({ size: 1000 }).then(res => res.content || [])
        ])
            .then(([loadedFolders, loadedSketches]) => {
                // Filter only illustrations (type 1) and posters (type 3)
                const filteredSketches = loadedSketches.filter(s => s.type === 1 || s.type === 3);
                setFolders(loadedFolders);
                setSketches(filteredSketches);
                setLoading(false);
            })
            .catch(err => {
                console.error("Failed to load folders and sketches", err);
                setError(true);
                setLoading(false);
            });
    }, [isOpen, reloadKey]);

    if (!isOpen) return null;

    const toggleFolder = (folderId) => {
        setExpandedFolders(prev => ({
            ...prev,
            [folderId]: !prev[folderId]
        }));
    };

    // Filter sketches based on search query
    const searchFilteredSketches = sketches.filter(s => 
        s.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    // Group sketches by folder
    const groupedSketches = {};
    
    // Initialize common files group
    groupedSketches['common-files'] = [];

    // Initialize all loaded folders
    folders.forEach(f => {
        groupedSketches[f.id] = [];
    });

    // Populate groups
    searchFilteredSketches.forEach(s => {
        if (s.folderId && groupedSketches[s.folderId]) {
            groupedSketches[s.folderId].push(s);
        } else {
            groupedSketches['common-files'].push(s);
        }
    });

    // Format relative edit times (e.g. "2 days ago")
    const getRelativeTimeString = (dateStr) => {
        if (!dateStr) return t('templates.submitSelector.editedToday');
        let normalized = dateStr;
        if (typeof dateStr === 'string' && !dateStr.endsWith('Z') && !dateStr.includes('+')) {
            normalized = dateStr + 'Z';
        }
        const parsedDate = new Date(normalized);
        const diff = Date.now() - parsedDate.getTime();
        
        const mins = Math.floor(diff / 60000);
        const hours = Math.floor(diff / 3600000);
        const days = Math.floor(diff / 86400000);
        
        if (mins < 2) return t('templates.submitSelector.editedJustNow');
        if (mins < 60) return t('templates.submitSelector.editedMinutes', { count: mins });
        if (hours < 24) return t('templates.submitSelector.editedHours', { count: hours });
        if (days === 1) return t('templates.submitSelector.editedYesterday');
        if (days < 7) return t('templates.submitSelector.editedDays', { count: days });
        return t('templates.submitSelector.editedOn', { date: parsedDate.toLocaleDateString() });
    };

    const handlePublishClick = () => {
        const selected = sketches.find(s => s.id === selectedSketchId);
        if (selected) {
            onSelectFile(selected);
        }
    };

    return (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[620px] overflow-hidden flex flex-col font-sans border border-gray-100 animate-tabFadeIn">
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 bg-gray-50/50">
                    <h3 className="font-bold text-[16px] text-gray-800">{t('templates.submitSelector.title')}</h3>
                    <button
                        onClick={onClose}
                        aria-label={t('common.close')}
                        className="text-gray-400 hover:text-gray-600 transition-colors w-8 h-8 rounded-full flex items-center justify-center hover:bg-gray-50 cursor-pointer"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 flex flex-col gap-5 max-h-[480px] overflow-y-auto custom-scrollbar">
                    {/* Search Field */}
                    <div className="flex items-center gap-2.5 bg-gray-50/60 border border-gray-200 rounded-lg px-3.5 py-2.5 shadow-inner">
                        <Search size={16} className="text-gray-400 flex-shrink-0" />
                        <input
                            type="text"
                            placeholder={t('templates.submitSelector.searchPlaceholder')}
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            className="border-none outline-none w-full text-[13px] text-gray-800 bg-transparent placeholder-gray-400 font-sans"
                        />
                    </div>

                    <h4 className="text-[11px] font-bold text-gray-500 uppercase tracking-wider mt-1">
                        {t('templates.submitSelector.selectHeading')}
                    </h4>

                    {loading ? (
                        <div className="flex flex-col items-center justify-center py-16 gap-3">
                            <RefreshCw size={24} className="text-[#2F8F6A] animate-spin" />
                            <span className="text-[12px] text-gray-400 font-medium">{t('templates.submitSelector.scanning')}</span>
                        </div>
                    ) : error ? (
                        <MessageBox
                            mode="inline"
                            type="error"
                            title={t('templates.submitSelector.loadFailedTitle')}
                            message={t('templates.submitSelector.loadFailed')}
                            closable={false}
                            actions={[{ label: t('templates.submitSelector.retry'), variant: 'secondary', closeOnClick: false, onClick: () => setReloadKey(k => k + 1) }]}
                        />
                    ) : (
                        <div className="flex flex-col gap-3">
                            {/* Render Common Files Folder first */}
                            {groupedSketches['common-files'].length > 0 && (
                                <div className="border border-gray-100 rounded-lg overflow-hidden bg-white shadow-sm">
                                    <button
                                        onClick={() => toggleFolder('common-files')}
                                        className="w-full px-4 py-3 flex items-center justify-between hover:bg-gray-50/50 transition-colors border-b border-gray-50"
                                    >
                                        <div className="flex items-center gap-3">
                                            {expandedFolders['common-files'] ? (
                                                <ChevronDown size={16} className="text-gray-400" />
                                            ) : (
                                                <ChevronRight size={16} className="text-gray-400" />
                                            )}
                                            <Folder size={16} className="text-gray-400" />
                                            <span className="text-[13px] font-semibold text-gray-700">{t('templates.submitSelector.commonFiles')}</span>
                                        </div>
                                        <span className="text-[11px] font-medium text-gray-400">
                                            {t('templates.submitSelector.fileCount', { count: groupedSketches['common-files'].length })}
                                        </span>
                                    </button>

                                    {expandedFolders['common-files'] && (
                                        <div className="divide-y divide-gray-50 bg-white">
                                            {groupedSketches['common-files'].map(sketch => (
                                                <label 
                                                    key={sketch.id} 
                                                    className="flex items-center gap-4 px-5 py-3.5 hover:bg-gray-50/30 cursor-pointer select-none"
                                                >
                                                    <input
                                                        type="radio"
                                                        name="selectedSketch"
                                                        checked={selectedSketchId === sketch.id}
                                                        onChange={() => setSelectedSketchId(sketch.id)}
                                                        className="accent-[#2F8F6A] w-4 h-4 cursor-pointer"
                                                    />
                                                    <div className="w-8 h-8 rounded-lg bg-gray-50 flex items-center justify-center flex-shrink-0 border border-gray-100">
                                                        {sketch.type === 3 ? (
                                                            <Image size={15} className="text-purple-600" />
                                                        ) : (
                                                            <PenTool size={15} className="text-blue-600" />
                                                        )}
                                                    </div>
                                                    <div className="flex flex-col">
                                                        <span className="text-[13px] font-medium text-gray-800">{sketch.name}</span>
                                                        <span className="text-[11px] text-gray-400 mt-0.5">
                                                            {sketch.type === 3 ? t('templates.submitSelector.typePoster') : t('templates.submitSelector.typeIllustration')} • {getRelativeTimeString(sketch.updatedAt)}
                                                        </span>
                                                    </div>
                                                </label>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Render User Folders */}
                            {folders.map(folder => {
                                const folderSketches = groupedSketches[folder.id] || [];
                                if (folderSketches.length === 0 && searchQuery) return null;

                                return (
                                    <div key={folder.id} className="border border-gray-100 rounded-lg overflow-hidden bg-white shadow-sm">
                                        <button
                                            onClick={() => toggleFolder(folder.id)}
                                            className="w-full px-4 py-3 flex items-center justify-between hover:bg-gray-50/50 transition-colors border-b border-gray-50"
                                        >
                                            <div className="flex items-center gap-3">
                                                {expandedFolders[folder.id] ? (
                                                    <ChevronDown size={16} className="text-gray-400" />
                                                ) : (
                                                    <ChevronRight size={16} className="text-gray-400" />
                                                )}
                                                <Folder size={16} className="text-[#2F8F6A] opacity-80" />
                                                <span className="text-[13px] font-semibold text-gray-700">{folder.name}</span>
                                            </div>
                                            <span className="text-[11px] font-medium text-gray-400">
                                                {t('templates.submitSelector.fileCount', { count: folderSketches.length })}
                                            </span>
                                        </button>

                                        {expandedFolders[folder.id] && (
                                            <div className="divide-y divide-gray-50 bg-white">
                                                {folderSketches.length === 0 ? (
                                                    <div className="py-4 text-center text-[12px] text-gray-400 font-medium">
                                                        {t('templates.submitSelector.emptyFolder')}
                                                    </div>
                                                ) : (
                                                    folderSketches.map(sketch => (
                                                        <label 
                                                            key={sketch.id} 
                                                            className="flex items-center gap-4 px-5 py-3.5 hover:bg-gray-50/30 cursor-pointer select-none"
                                                        >
                                                            <input
                                                                type="radio"
                                                                name="selectedSketch"
                                                                checked={selectedSketchId === sketch.id}
                                                                onChange={() => setSelectedSketchId(sketch.id)}
                                                                className="accent-[#2F8F6A] w-4 h-4 cursor-pointer"
                                                            />
                                                            <div className="w-8 h-8 rounded-lg bg-gray-50 flex items-center justify-center flex-shrink-0 border border-gray-100">
                                                                {sketch.type === 3 ? (
                                                                    <Image size={15} className="text-purple-600" />
                                                                ) : (
                                                                    <PenTool size={15} className="text-blue-600" />
                                                                )}
                                                            </div>
                                                            <div className="flex flex-col">
                                                                <span className="text-[13px] font-medium text-gray-800">{sketch.name}</span>
                                                                <span className="text-[11px] text-gray-400 mt-0.5">
                                                                    {sketch.type === 3 ? t('templates.submitSelector.typePoster') : t('templates.submitSelector.typeIllustration')} • {getRelativeTimeString(sketch.updatedAt)}
                                                                </span>
                                                            </div>
                                                        </label>
                                                    ))
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="border-t border-gray-100 px-6 py-4 bg-gray-50/50 flex items-center justify-end gap-3">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 border border-gray-200 bg-white text-gray-600 rounded-lg text-[13px] font-semibold hover:bg-gray-50 transition-colors cursor-pointer"
                    >
                        {t('common.cancel')}
                    </button>
                    <button
                        onClick={handlePublishClick}
                        disabled={!selectedSketchId || loading}
                        className="px-5 py-2 text-white rounded-lg text-[13px] font-semibold flex items-center gap-1.5 transition-opacity cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        style={{ background: brand.primary }}
                    >
                        {t('templates.submitSelector.submit')}
                    </button>
                </div>
            </div>
        </div>
    );
}
