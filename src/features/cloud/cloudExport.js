import { triggerExport, pollExportStatus } from '@/services/exportApi';

/** Thrown for every cloud-export outcome the UI has to explain; `code` maps to `cloud.error.<code>`. */
export class CloudExportError extends Error {
    constructor(code, message) {
        super(message || code);
        this.name = 'CloudExportError';
        this.code = code;
    }
}

const IN_PROGRESS = new Set(['PENDING', 'RUNNING', 'DELIVERING']);
const POLL_INTERVAL_MS = 2000;
const MAX_WAIT_MS = 5 * 60 * 1000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Runs one export to a cloud drive and resolves { externalFileUrl } when the file has landed.
 * - CLOUD_FOLDER_REQUIRED (first export) and CLOUD_FOLDER_MISSING (folder deleted) call `pickFolder`
 *   and retry once with the chosen folder; cancelling the picker throws CLOUD_CANCELLED.
 * - CLOUD_NOT_CONNECTED / CLOUD_AUTH_EXPIRED are thrown for the caller to turn into a connect prompt.
 * `initialFolder` ({ id, name }) is a folder the user already picked (e.g. "change folder").
 */
export async function runCloudExport({ sketchId, format, slideIds, options, provider, pickFolder, initialFolder = null, onStatus }) {
    let folder = initialFolder;
    let pickedDuringFailure = false;

    const start = async () => {
        for (;;) {
            try {
                return await triggerExport(sketchId, { format, slideIds, options, destination: provider, cloudFolder: folder });
            } catch (err) {
                if (err.code === 'CLOUD_FOLDER_REQUIRED' && !folder) {
                    folder = await pickOrCancel(pickFolder);
                    continue;
                }
                if (err.code) throw new CloudExportError(err.code, err.message);
                throw err;
            }
        }
    };

    let job = await start();

    const startedAt = Date.now();
    for (;;) {
        let poll = await pollExportStatus(job.jobId);
        while (IN_PROGRESS.has(poll.status)) {
            if (Date.now() - startedAt > MAX_WAIT_MS) throw new CloudExportError('CLOUD_DELIVERY_TIMEOUT');
            onStatus?.(poll.status);
            await sleep(POLL_INTERVAL_MS);
            poll = await pollExportStatus(job.jobId);
        }
        if (poll.status === 'COMPLETED' && poll.externalFileUrl) {
            return { externalFileUrl: poll.externalFileUrl };
        }
        if (poll.status === 'FAILED' && poll.cloudErrorCode === 'CLOUD_FOLDER_MISSING' && !pickedDuringFailure) {
            pickedDuringFailure = true;
            folder = await pickOrCancel(pickFolder);
            job = await start();
            continue;
        }
        // No cloud error code means the deck itself failed to build (before any upload was attempted).
        throw new CloudExportError(poll.cloudErrorCode || 'EXPORT_FAILED', poll.errorMessage);
    }
}

async function pickOrCancel(pickFolder) {
    const picked = await pickFolder();
    if (!picked) throw new CloudExportError('CLOUD_CANCELLED');
    return picked;
}
