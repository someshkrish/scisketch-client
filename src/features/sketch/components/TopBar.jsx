import { useEffect, useState } from "react";
import { AiOutlineCloudUpload, AiOutlineCloudSync, AiOutlineCloud } from "react-icons/ai";
import { IoMdRedo, IoMdUndo } from "react-icons/io";
import { MdOutlineMenu } from "react-icons/md";
import { Download, RefreshCw, Globe, FileText, BookmarkPlus, History } from "lucide-react";
import { useAuth } from "@/features/auth";
import ProfileMenu from "@/components/ProfileMenu";
import { Tooltip } from "@/components/ui";
import { useNavigate } from "react-router-dom";
import { LanguageSwitcher, useI18n } from "@/features/i18n";
import { runGuarded } from "@/utils/unsavedChangesGuard";
import LintButton from "./lint/LintButton";

const DEFAULT_FILE_NAME = "Untitled Sketch";

/**
 * syncStatus: 'idle' | 'syncing' | 'error' | 'auth-expired' (session expired, changes not saved)
 */
export default function TopNav({
    showRuler,
    canUndo = false,
    canRedo = false,
    onUndo,
    onRedo,
    undoRedoBlockedLabel,
    fileName = DEFAULT_FILE_NAME,
    onFileNameChange,
    syncStatus = 'idle',
    onSyncClick,
    onExportClick,
    onPublishClick,
    onMethodsClick,
    lint,
    revisions,
    centerElement,
}) {
    const { t } = useI18n();
    const [isEditing, setIsEditing] = useState(false);
    const [draftFileName, setDraftFileName] = useState(fileName || DEFAULT_FILE_NAME);
    const { profile } = useAuth();

    const navigate = useNavigate();

    useEffect(() => {
        if (!isEditing) {
            setDraftFileName(fileName || DEFAULT_FILE_NAME);
        }
    }, [fileName, isEditing]);

    const commitFileName = () => {
        const nextName = (draftFileName || "").trim() || DEFAULT_FILE_NAME;
        setDraftFileName(nextName);
        onFileNameChange?.(nextName);
        setIsEditing(false);
    };

    const handleBlur = () => commitFileName();
    const handleKeyDown = (e) => {
        if (e.key === "Enter") { e.preventDefault(); commitFileName(); return; }
        if (e.key === "Escape") { setDraftFileName(fileName || DEFAULT_FILE_NAME); setIsEditing(false); }
    };

    // ── Cloud icon ─────────────────────────────────────────────────────────

    const cloudLabel = syncStatus === 'syncing'
        ? t('sketch.topBar.syncing')
        : syncStatus === 'error'
        ? t('sketch.topBar.syncFailed')
        : syncStatus === 'auth-expired'
        ? t('sketch.sync.notSavedSignIn')
        : t('sketch.topBar.synced');

    const cloudFailed = syncStatus === 'error' || syncStatus === 'auth-expired';
    const cloudColor = cloudFailed ? '#C0392B' : '#6B8F78';

    return (
        <>
            {/* Sync animation keyframes injected once */}
            <style>{`
                @keyframes cloud-spin {
                    0%   { transform: rotate(0deg) scale(1); }
                    50%  { transform: rotate(180deg) scale(1.1); }
                    100% { transform: rotate(360deg) scale(1); }
                }
                @keyframes cloud-pulse {
                    0%, 100% { opacity: 1; }
                    50%       { opacity: 0.4; }
                }
            `}</style>

            <div
                className={`absolute ${showRuler ? "top-6" : "top-3"} ${showRuler ? "left-6" : "left-3"} z-40 flex h-[42px] items-center
                            bg-white/60 backdrop-blur-2xl shadow-[0_0_12px_0_rgba(0,0,0,0.15)]
                            rounded-xl px-3 py-1 w-fit`}
            >
                {/* Left side */}
                <div className="flex items-center space-x-1">
                    <button className="p-1 hover:bg-gray-100 rounded-full">
                        <MdOutlineMenu size={18} />
                    </button>

                    <img
                        src="/big%20logo%202.png"
                        alt="SCI Logo"
                        className="h-9 w-9 object-contain mr-1 -my-1 cursor-pointer hover:opacity-80 transition-opacity"
                        onClick={() => runGuarded(() => navigate('/dashboard'))}
                    />
                </div>

                {/* Separator */}
                <div className="h-4 border-l border-gray-300 mx-3"></div>

                {/* Editable Middle */}
                <div className="px-2">
                    {isEditing ? (
                        <input
                            type="text"
                            value={draftFileName}
                            onChange={(e) => setDraftFileName(e.target.value)}
                            onBlur={handleBlur}
                            onKeyDown={handleKeyDown}
                            autoFocus
                            className="border-none outline-none bg-transparent text-gray-700 font-medium text-xs"
                        />
                    ) : (
                        <span
                            onClick={() => { setDraftFileName(fileName || DEFAULT_FILE_NAME); setIsEditing(true); }}
                            className="text-gray-700 font-medium text-xs cursor-text"
                        >
                            {fileName}
                        </span>
                    )}
                </div>

                {/* Right side: cloud icon + undo/redo */}
                <div className="flex items-center space-x-1">
                    {/* Cloud sync icon */}
                    <Tooltip label={cloudLabel}>
                        <button
                            onClick={onSyncClick}
                            className="p-1 hover:bg-gray-100 rounded-full flex items-center justify-center cursor-pointer"
                            style={{ color: cloudColor }}
                            aria-label={cloudLabel}
                        >
                            {syncStatus === 'syncing' ? (
                                <div className="relative inline-flex items-center justify-center w-[18px] h-[18px]">
                                    <AiOutlineCloud size={18} />
                                    <RefreshCw 
                                        size={7} 
                                        strokeWidth={3}
                                        className="absolute mt-[1.5px]" 
                                        style={{ animation: 'cloud-spin 1s linear infinite' }} 
                                    />
                                </div>
                            ) : (
                                <AiOutlineCloudUpload
                                    size={18}
                                    style={{
                                        animation: cloudFailed ? 'cloud-pulse 1.2s ease-in-out infinite' : 'none',
                                    }}
                                />
                            )}
                        </button>
                    </Tooltip>

                    <div className="h-4 border-l border-gray-300 mx-3"></div>

                    <Tooltip label={undoRedoBlockedLabel || t('sketch.topBar.undo')}>
                        <button
                            onClick={onUndo}
                            disabled={!canUndo}
                            className={`p-1 rounded-full ${canUndo ? "hover:bg-gray-100 text-gray-700" : "text-gray-300 cursor-not-allowed"}`}
                        >
                            <IoMdUndo size={18} />
                        </button>
                    </Tooltip>
                    <Tooltip label={undoRedoBlockedLabel || t('sketch.topBar.redo')}>
                        <button
                            onClick={onRedo}
                            disabled={!canRedo}
                            className={`p-1 rounded-full ${canRedo ? "hover:bg-gray-100 text-gray-700" : "text-gray-300 cursor-not-allowed"}`}
                        >
                            <IoMdRedo size={18} />
                        </button>
                    </Tooltip>

                    {/* Saved revisions of this illustration (only passed for a signed-in editor of a saved illustration) */}
                    {revisions && (
                        <>
                            <div className="h-4 border-l border-gray-300 mx-3"></div>
                            <Tooltip label={t('revision.button.save')}>
                                <button
                                    type="button"
                                    onClick={revisions.onSave}
                                    aria-label={t('revision.button.save')}
                                    className="p-1 hover:bg-gray-100 rounded-full text-gray-700"
                                >
                                    <BookmarkPlus size={18} />
                                </button>
                            </Tooltip>
                            <Tooltip label={t('revision.button.history')}>
                                <button
                                    type="button"
                                    onClick={(e) => revisions.onHistory(e.currentTarget.getBoundingClientRect())}
                                    aria-label={t('revision.button.history')}
                                    aria-expanded={!!revisions.historyOpen}
                                    className={`relative p-1 rounded-full text-gray-700 ${revisions.historyOpen ? "bg-gray-100" : "hover:bg-gray-100"}`}
                                >
                                    <History size={18} />
                                    {revisions.hasFinal && <span aria-hidden className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-[#2F8F6A]" />}
                                </button>
                            </Tooltip>
                        </>
                    )}
                </div>
            </div>

            {/* Right pill — Export + Profile */}
            <div
                className={`absolute ${showRuler ? "top-6" : "top-3"} ${showRuler ? "right-6" : "right-3"} z-40 flex h-[42px] items-center gap-3 rounded-xl px-2 py-2 backdrop-blur-2xl shadow-[0_0_12px_0_rgba(0,0,0,0.15)]`}
                style={{ background: 'rgba(255,255,255,0.78)' }}
            >
                {onPublishClick && (
                    <button
                        type="button"
                        onClick={onPublishClick}
                        className="flex h-[32px] items-center gap-2 rounded-lg px-4 text-[12px] font-semibold transition-all hover:bg-[#1a382f]"
                        style={{ background: '#23493E', color: '#FFFFFF' }}
                    >
                        <Globe size={14} />
                        {t('publish.icon.publish')}
                    </button>
                )}

                {onMethodsClick && (
                    <Tooltip label={t('export.methods.title')}>
                        <button
                            type="button"
                            onClick={onMethodsClick}
                            className="flex h-[32px] w-[32px] items-center justify-center rounded-lg border border-gray-200 hover:bg-gray-50 transition-all"
                            style={{ background: '#FFFFFF', color: '#23493E' }}
                        >
                            <FileText size={14} />
                        </button>
                    </Tooltip>
                )}

                {/* Layout check of the active slide (illustration only: SketchPage passes `lint` only then) */}
                {lint && <LintButton lint={lint} />}

                <button
                    type="button"
                    onClick={onExportClick}
                    className="flex h-[32px] items-center gap-2 rounded-lg px-4 text-[12px] font-semibold transition-all border border-gray-200 hover:bg-gray-50"
                    style={{ background: '#FFFFFF', color: '#23493E' }}
                >
                    <Download size={14} />
                    {t('graph.report.export')}
                </button>

                <LanguageSwitcher menuAlign="end" iconOnly />

                {/* No account yet while anonymous -- profile is null until AuthContext's
                    getMe() resolves against a real session, nothing to show here. */}
                {profile && (
                    <ProfileMenu
                        profile={profile}
                        screenRightOffset={showRuler ? 24 : 12}
                    />
                )}
            </div>

            {/* Center Pill / Element */}
            {centerElement && (
                <div className={`absolute ${showRuler ? "top-6" : "top-3"} left-1/2 -translate-x-1/2 z-40 flex items-center`}>
                    {centerElement}
                </div>
            )}
        </>
    );
}
