import { useCallback, useRef, useState } from 'react';
import { useI18n } from '@/features/i18n';
import { createCloudFolder, getGooglePickerConfig } from '@/services/cloudApi';
import { openGoogleFolderPicker } from './googleFolderPicker';
import GoogleFolderChoice from './GoogleFolderChoice';
import OneDriveFolderBrowser from './OneDriveFolderBrowser';

/**
 * Returns { pickFolder, portal }. pickFolder(provider) -> Promise<{ id, name } | null> (null = cancelled).
 * Google: a "choose existing / create new" dialog, then Google's hosted Picker for existing folders.
 * OneDrive: our own browser dialog (which can also create a folder). Mount `portal` once.
 */
export function useCloudFolderPicker() {
    const { locale } = useI18n();
    const [googleChoiceOpen, setGoogleChoiceOpen] = useState(false);
    const [browserOpen, setBrowserOpen] = useState(false);
    const resolverRef = useRef(null);

    const settle = useCallback((fn, value) => {
        const pending = resolverRef.current;
        resolverRef.current = null;
        pending?.[fn]?.(value);
    }, []);

    const pickFolder = useCallback((provider) => new Promise((resolve, reject) => {
        resolverRef.current = { resolve, reject };
        if (provider === 'GOOGLE_DRIVE') setGoogleChoiceOpen(true);
        else if (provider === 'ONEDRIVE') setBrowserOpen(true);
        else settle('reject', new Error(`No folder picker for ${provider}`));
    }), [settle]);

    const chooseExistingGoogle = useCallback(async () => {
        setGoogleChoiceOpen(false);
        try {
            const cfg = await getGooglePickerConfig();
            settle('resolve', await openGoogleFolderPicker({ ...cfg, locale }));
        } catch (err) {
            settle('reject', err);
        }
    }, [locale, settle]);

    const createGoogleFolder = useCallback(async (name) => {
        const folder = await createCloudFolder('GOOGLE_DRIVE', { name });
        setGoogleChoiceOpen(false);
        settle('resolve', folder);
    }, [settle]);

    const portal = (
        <>
            <GoogleFolderChoice
                visible={googleChoiceOpen}
                onExisting={chooseExistingGoogle}
                onCreate={createGoogleFolder}
                onCancel={() => { setGoogleChoiceOpen(false); settle('resolve', null); }}
            />
            <OneDriveFolderBrowser
                visible={browserOpen}
                onSelect={(folder) => { setBrowserOpen(false); settle('resolve', folder); }}
                onCancel={() => { setBrowserOpen(false); settle('resolve', null); }}
            />
        </>
    );

    return { pickFolder, portal };
}
