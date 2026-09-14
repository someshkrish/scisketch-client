import { useEffect, useRef } from 'react';
import WorkspacePickerCard from './WorkspacePickerCard';

/**
 * "Switch workspace" as a popup over the current page, instead of navigating away to
 * /workspaces and losing whatever the user was looking at. Closes on Escape or a click
 * outside the card, same interaction as InviteModal's scrim.
 */
export default function WorkspacePickerPopup({ onClose, onSwitched }) {
    const cardRef = useRef(null);

    useEffect(() => {
        function handleMouseDown(e) {
            if (cardRef.current && !cardRef.current.contains(e.target)) {
                onClose();
            }
        }
        function handleKeyDown(e) {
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
                <WorkspacePickerCard onContinue={() => onSwitched?.()} />
            </div>
        </div>
    );
}
