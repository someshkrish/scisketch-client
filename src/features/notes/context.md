# Notes (`features/notes`)

The page where a researcher keeps what they collected (selections, links, papers, AI answers, their own text), grouped into notebooks so an assistant can build a cited figure from one. Server: `NoteController` (`/notes/v1`), rules in `NoteService`; product and design in `docs/notes-feature/`; reference in `DOCUMENTATION.md` §16.

## Screen

`/dashboard/notes` (inside the dashboard shell, sidebar footer entry `nav.notes` from `features/dashboard/navConfig.js`, so the command palette lists it too).

| File | Purpose |
| :-- | :-- |
| `NotesPage.jsx` | state and layout: header (search, Add note), library/notebooks rail, note grid with kind filter and pagination, detail panel |
| `NotebookRail.jsx` | All notes, Inbox, notebooks with counts, inline "new notebook" box |
| `NoteCard.jsx` | one note in the grid |
| `NoteDetail.jsx` | the selected note: text, source, why saved, notebooks; edit, pin, delete, add to / remove from a notebook |
| `AddNoteDialog.jsx` | add a note by hand (text, picture, PDF, link; own-note, paper, AI answer and article notes still exist and filter, but arrive from the extension or an agent). A picture uses `components/ui/ImagePicker` (choose a file, drop, or paste a screenshot) and `notesApi.captureImageNote` (multipart `POST /notes/v1/capture/image`); pasting a picture anywhere on the page (`NotesPage`) opens the dialog with it already chosen. A PDF (kind `FILE`) uses `components/ui/PdfPicker` and `notesApi.capturePdfNote` (multipart `POST /notes/v1/capture/pdf`); the detail panel shows an Open PDF link and the page count |
| `youtube.js` | YouTube helpers for `AddNoteDialog`: `youtubeVideoId` (watch / youtu.be / shorts / embed), `parseMoments` (one `m:ss label` per line, sorted, de-duplicated, max 50), `momentsToMarkdown` (each moment a `watch?v=ID&t=Ns` deep link). A pasted YouTube link shows an optional Timestamps field; the moments go into the note body (and the link is stored as the plain watch URL) so an assistant reading the note can open the video at each point. No server change. |
| `kinds.js` | icons, colours and which kinds can be added by hand |
| `../../services/notesApi.js` | the API calls |

## Rules worth knowing

- Which notebook is open is in the address (`?notebook=<id>|inbox`), so a link or reload returns to it. The sidebar highlight is by pathname, which is why it is a query and not a path segment.
- The dashboard shell does not scroll (`overflow: hidden`), so each pane scrolls itself. Below 1180px the detail panel becomes a slide-over with a close button.
- A saved note's text is shown as plain text only (`whiteSpace: pre-wrap`), never as HTML.
- Saving the same thing twice returns the existing note; the page says "already saved" rather than showing an error.
- Errors come back with a stable `code`; the page shows `notes.error.<code>`. Add a code to `KNOWN_ERRORS` in `NotesPage.jsx` and `AddNoteDialog.jsx` and to all three locale files together.
- Reuses `components/ui` (`CustomDropdown`, `ConfirmDialog`, `MessageBox`, `Pagination`); no raw `<select>`, no `window.confirm`.
- All text is `notes.*` in the i18n catalog (en, ta, hi).
