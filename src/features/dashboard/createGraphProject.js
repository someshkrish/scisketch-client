import { createSketch, moveSketch } from '@/services';

/**
 * Creates a fresh "Untitled Graph" sketch (type 4) -- the one place this logic lives.
 * Graph creation is special-cased everywhere it's offered (SideNavBar's CREATE_MENU,
 * SketchGrid's empty-state menu, the command palette): unlike Illustration/Poster,
 * there's no page that creates itself on mount from a bare URL -- the caller creates
 * the sketch first, then navigates straight to `/analysis?projectId=<id>`, which
 * already has its own complete "add a dataset" empty state for a brand-new project.
 * (There used to be a separate `/graph` upload-landing page filling this gap; it was
 * only ever reached as an error fallback here and has been removed entirely.)
 */
export async function createGraphProject({ folderId } = {}) {
    const project = await createSketch('Untitled Graph', 4);
    if (folderId) {
        await moveSketch(project.id, folderId);
    }
    return project;
}
