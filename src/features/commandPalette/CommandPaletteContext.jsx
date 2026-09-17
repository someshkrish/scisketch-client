import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const CommandPaletteContext = createContext(null);

/** Owns just the open/closed state and the global ⌘K/Ctrl+K shortcut -- mounted once
 * inside ProtectedAppLayout so the shortcut works from any authenticated page, not only
 * wherever the search-bar trigger happens to be rendered. */
export function CommandPaletteProvider({ children }) {
    const [open, setOpen] = useState(false);

    const openPalette = useCallback(() => setOpen(true), []);
    const closePalette = useCallback(() => setOpen(false), []);

    useEffect(() => {
        function handleKeyDown(e) {
            const isMod = e.metaKey || e.ctrlKey;
            if (isMod && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setOpen((v) => !v);
            }
        }
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    return (
        <CommandPaletteContext.Provider value={{ open, openPalette, closePalette }}>
            {children}
        </CommandPaletteContext.Provider>
    );
}

export function useCommandPalette() {
    const context = useContext(CommandPaletteContext);
    if (!context) {
        throw new Error('useCommandPalette must be used within CommandPaletteProvider');
    }
    return context;
}
