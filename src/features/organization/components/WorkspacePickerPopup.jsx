import { useEffect, useRef } from 'react';
import WorkspacePickerCard from './WorkspacePickerCard';

/**
 * "Switch workspace" as a popup over the current page, instead of navigating away to
 * /workspaces and losing whatever the user was looking at. Closes on Escape or a click
 * outside the card, same interaction as InviteModal's scrim.
 */
export default function WorkspacePickerPopup({ onClose, onSwitched }) {
    const cardRef = useRef(null);
    // Suspends outside-click/Escape handling while WorkspacePickerCard has its own
    // ConfirmDialog (leave-organization) open -- that dialog portals to document.body,
    // so it isn't inside cardRef's DOM subtree and would otherwise read as "outside"
    // and close this whole popup out from under it. See WorkspacePickerCard's
    // onModalStateChange docstring.
    const nestedDialogOpenRef = useRef(false);

    useEffect(() => {
        function handleMouseDown(e) {
            if (nestedDialogOpenRef.current) return;
            if (cardRef.current && !cardRef.current.contains(e.target)) {
                onClose();
            }
        }
        function handleKeyDown(e) {
            if (nestedDialogOpenRef.current) return;
            if (e.key === 'Escape') onClose();
        }
        document.addEventListener('mousedown', handleMouseDown);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleMouseDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [onClose]);

    return (
        <div style={{
            position: 'fixed', inset: 0, background: 'rgba(20,26,22,0.45)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
        }}>
            <div
                ref={cardRef}
                className="w-full max-w-md mx-4 rounded-[28px] border border-black/5 bg-white p-9 shadow-[0_18px_60px_rgba(0,0,0,0.08)]"
            >
                <WorkspacePickerCard
                    onContinue={() => onSwitched?.()}
                    onModalStateChange={(open) => { nestedDialogOpenRef.current = open; }}
                />
            </div>
        </div>
    );
}
