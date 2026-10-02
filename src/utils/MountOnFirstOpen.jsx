import { Suspense, useState } from 'react';
import ErrorBoundary from '@/components/ui/ErrorBoundary';

/**
 * Lazy-modal gate: renders `children` (inside Suspense) only once `isOpen` has been true,
 * then keeps them mounted so the modal's internal state survives close/reopen.
 * Pair with `React.lazy` so a heavy modal's chunk is fetched on first open, not at page load.
 */
export default function MountOnFirstOpen({ isOpen, children }) {
    const [everOpened, setEverOpened] = useState(isOpen);
    if (isOpen && !everOpened) setEverOpened(true);
    if (!everOpened) return null;
    return (
        <ErrorBoundary variant="compact">
            <Suspense fallback={null}>{children}</Suspense>
        </ErrorBoundary>
    );
}
