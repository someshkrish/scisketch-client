import { createContext, useContext, useEffect, useMemo, useState, useRef } from 'react';

const AuthContext = createContext(null);

const PROVIDER_DEFAULTS = {
    manual: { enabled: true },
    google: { enabled: false },
    microsoft: { enabled: false },
    zoho: { enabled: false },
};

async function parseJson(response) {
    const text = await response.text();
    if (!text) return null;
    try {
        return JSON.parse(text);
    } catch {
        return null;
    }
}

export function AuthProvider({ children }) {
    const [status, setStatus] = useState('loading');
    const [profile, setProfile] = useState(null);
    const [providers, setProviders] = useState(PROVIDER_DEFAULTS);

    const loadProviders = async () => {
        try {
            const response = await fetch('/api/auth/v1/providers', { credentials: 'include' });
            if (!response.ok) return;
            const payload = await parseJson(response);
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
            const response = await fetch('/api/auth/v1/me', { credentials: 'include' });
            if (!response.ok) {
                setProfile(null);
                setStatus('anonymous');
                return;
            }
            const payload = await parseJson(response);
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
        const response = await fetch('/api/auth/v1/login', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ emailId: email, password }),
        });

        const payload = await parseJson(response);
        if (!response.ok) {
            throw new Error(payload?.error || 'Unable to sign in.');
        }

        setProfile(payload?.profile ?? null);
        setStatus('authenticated');
        return payload;
    };

    const register = async ({ displayName, email, password }) => {
        const response = await fetch('/api/accounts/v1/create', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userName: displayName, emailId: email, password }),
        });

        const payload = await parseJson(response);
        if (!response.ok) {
            throw new Error(payload?.error || 'Unable to create account.');
        }

        setProfile(payload?.profile ?? null);
        setStatus('authenticated');
        return payload;
    };

    const logout = async () => {
        try {
            await fetch('/api/auth/v1/logout', {
                method: 'POST',
                credentials: 'include',
            });
        } finally {
            setProfile(null);
            setStatus('anonymous');
        }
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
