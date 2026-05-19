import { useState, useCallback, useEffect } from 'react';

const FAVORITES_KEY = 'sci-sketch-favorites';

export function getFavorites() {
    try {
        const data = localStorage.getItem(FAVORITES_KEY);
        return data ? JSON.parse(data) : [];
    } catch (err) {
        console.error('Failed to get favorites', err);
        return [];
    }
}

export function useFavorites() {
    const [favorites, setFavorites] = useState(getFavorites);

    useEffect(() => {
        const handleStorageChange = () => {
            setFavorites(getFavorites());
        };

        // Listen for cross-tab storage changes
        window.addEventListener('storage', handleStorageChange);
        // Listen for in-app custom event
        window.addEventListener('favoritesUpdated', handleStorageChange);

        return () => {
            window.removeEventListener('storage', handleStorageChange);
            window.removeEventListener('favoritesUpdated', handleStorageChange);
        };
    }, []);

    const triggerUpdate = () => {
        window.dispatchEvent(new Event('favoritesUpdated'));
    };

    const addFavorite = useCallback((shape) => {
        try {
            const current = getFavorites();

            // Check for duplicate based on visual heuristics matching isFavorite()
            const isDup = current.findIndex(item =>
                item.config.type === shape.type &&
                item.config.fill === shape.fill &&
                item.config.stroke === shape.stroke
            );

            let workingList = current;

            if (isDup >= 0) {
                // Duplicate found, ask user
                const confirmReplace = window.confirm("This exact shape configuration is already in your favorites. Do you want to replace it?");
                if (!confirmReplace) {
                    return false; // User cancelled
                }
                // Remove the old duplicate so we can push the new one to the front
                workingList = [...current];
                workingList.splice(isDup, 1);
            }

            // Clean up the object to make it a reusable template
            const template = { ...shape };
            delete template.id; // It will get a new ID when added

            // Keep x/y at 0 so it aligns to mouse correctly on drop
            template.x = 0;
            template.y = 0;

            // Assign a custom template ID for rendering in the panel
            const favoriteItem = {
                id: `fav-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                name: shape.objectName || shape.name || shape.type || 'Custom Shape',
                category: 'favorites',
                config: template,
            };

            const updated = [favoriteItem, ...workingList];
            localStorage.setItem(FAVORITES_KEY, JSON.stringify(updated));
            setFavorites(updated);
            triggerUpdate();
            return true;
        } catch (err) {
            console.error('Failed to add favorite', err);
            return false;
        }
    }, []);

    const removeFavorite = useCallback((id) => {
        try {
            const current = getFavorites();
            const updated = current.filter(item => item.id !== id);
            localStorage.setItem(FAVORITES_KEY, JSON.stringify(updated));
            setFavorites(updated);
            triggerUpdate();
        } catch (err) {
            console.error('Failed to remove favorite', err);
        }
    }, []);

    const isFavorite = useCallback((shape) => {
        // Basic heuristic to detect if the current active shape matches any favorite config precisely
        // Since names and colors can be identical, we check a few key properties.
        // In strict mode, we could just say "favorites don't track original instances", but having a toggle UI is nice.
        if (!shape) return false;
        const current = getFavorites();
        return current.some(item =>
            item.config.type === shape.type &&
            item.config.fill === shape.fill &&
            item.config.stroke === shape.stroke
        );
    }, [favorites]);

    return { favorites, addFavorite, removeFavorite, isFavorite };
}
