import { useCallback, useEffect, useState } from 'react';
import { getCloudConnections } from '@/services/cloudApi';

/** The caller's cloud connections ([{ provider, connected, configured, accountEmail }]); empty while loading or signed out. */
export function useCloudConnections(enabled = true) {
    const [connections, setConnections] = useState([]);

    const refresh = useCallback(async () => {
        try {
            setConnections(await getCloudConnections());
        } catch {
            setConnections([]);
        }
    }, []);

    useEffect(() => {
        if (enabled) refresh();
    }, [enabled, refresh]);

    const connectedProviders = connections.filter((c) => c.connected).map((c) => c.provider);
    return { connections, connectedProviders, isConnected: (p) => connectedProviders.includes(p), refresh };
}
