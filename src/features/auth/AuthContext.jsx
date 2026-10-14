import { createContext, useContext, useEffect, useMemo, useState, useRef } from 'react';

const AuthContext = createContext(null);

const PROVIDER_DEFAULTS = {
    manual: { enabled: true },
    google: { enabled: false },
    microsoft: { enabled: false },
    zoho: { enabled: false },
};

import { getProviders, getMe, login as apiLogin, register as apiRegister, logout as apiLogout } from '@/services';

export function AuthProvider({ children }) {
    const [status, setStatus] = useState('loading');
    const [profile, setProfile] = useState(null);
    const [providers, setProviders] = useState(PROVIDER_DEFAULTS);

    const loadProviders = async () => {
        try {
            const payload = await getProviders();
            if (payload?.providers) {
                setProviders({ ...PROVIDER_DEFAULTS, ...payload.providers });
            }
        } catch {
            setProviders(PROVIDER_DEFAULTS);
        }
    };

    const refreshSession = async () => {
        setStatus('loading');
        try {
            const payload = await getMe();
            setProfile(payload);
            setStatus('authenticated');
        } catch {
            setProfile(null);
            setStatus('anonymous');
        }
    };

    const initialLoadRef = useRef(false);
    useEffect(() => {
        if (initialLoadRef.current) return;
        initialLoadRef.current = true;
        
        loadProviders();
        refreshSession();
    }, []);

    const login = async ({ email, password }) => {
        const payload = await apiLogin({ email, password });
        setProfile(payload?.profile ?? null);
        setStatus('authenticated');
        return payload;
    };

    const register = async ({ displayName, email, password }) => {
        const payload = await apiRegister({ displayName, email, password });
        setProfile(payload?.profile ?? null);
        setStatus('authenticated');
        return payload;
    };

    const logout = async () => {
        try {
            await apiLogout();
        } finally {
            setProfile(null);
            setStatus('anonymous');
        }
    };

    // A page that learned the session is dead (an autosave 401) and is being left calls this in the same tick
    // as its navigation, so the destination's first render already sees 'anonymous' and ProtectedAppLayout
    // redirects to /login instead of rendering a dashboard that can only 401. No network call: the server has
    // already said so. Never call it merely on entering that state -- it would redirect the user off the page
    // they are trying to keep.
    const markSessionExpired = () => {
        setProfile(null);
        setStatus('anonymous');
    };

    const value = useMemo(() => ({
        status,
        profile,
        providers,
        isAuthenticated: status === 'authenticated',
        refreshSession,
        login,
        register,
        logout,
        markSessionExpired,
    }), [status, profile, providers]);

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within AuthProvider');
    }
    return context;
}
