/**
 * YouTube helpers for the "Add a note" form: a pasted watch link can carry timestamps ("moments") that are written into the
 * note's text as deep links, so an assistant reading the note can open the video at each point.
 */
const ID = /^[A-Za-z0-9_-]{11}$/;
export const MAX_MOMENTS = 50;

/** The 11-character video id of a YouTube watch / youtu.be / shorts / embed link, or null. */
export function youtubeVideoId(raw) {
    let u;
    try {
        u = new URL((raw || '').trim());
    } catch {
        return null;
    }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const host = u.hostname.toLowerCase().replace(/^www\.|^m\./, '');
    let id = null;
    if (host === 'youtu.be') id = u.pathname.split('/')[1];
    else if (host === 'youtube.com' || host === 'music.youtube.com') {
        if (u.pathname === '/watch') id = u.searchParams.get('v');
        else {
            const m = u.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/);
            if (m) id = m[1];
        }
    }
    return id && ID.test(id) ? id : null;
}

export const watchUrl = (id, seconds) => `https://www.youtube.com/watch?v=${id}${seconds ? `&t=${seconds}s` : ''}`;

export function formatTime(total) {
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

// "1:23", "01:02:03" or plain seconds ("83") -> seconds, or null.
function parseClock(token) {
    if (/^\d+$/.test(token)) return Number(token);
    const parts = token.split(':');
    if (parts.length < 2 || parts.length > 3 || !parts.every((p) => /^\d{1,2}$/.test(p))) return null;
    const nums = parts.map(Number);
    if (nums.slice(1).some((n) => n > 59)) return null;
    return nums.reduce((acc, n) => acc * 60 + n, 0);
}

/**
 * One moment per line: "<time> <label>", the label optional ("1:23 Guide RNA binds", "83", "1:02:03").
 * Returns { moments: [{ s, label }] (sorted, de-duplicated by second), badLine: 1-based line number of the first bad line or 0 }.
 */
export function parseMoments(text) {
    const seen = new Map();
    const lines = (text || '').split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i].trim();
        if (!line) continue;
        const [token, ...rest] = line.split(/\s+/);
        const s = parseClock(token);
        if (s === null || s > 86400) return { moments: [], badLine: i + 1 };
        if (!seen.has(s)) seen.set(s, rest.join(' ').replace(/^[-–—:]\s*/, '').trim().slice(0, 200));
    }
    const moments = [...seen.entries()].map(([s, label]) => ({ s, label })).sort((a, b) => a.s - b.s);
    return { moments: moments.slice(0, MAX_MOMENTS), badLine: 0 };
}

/** The moments as Markdown, each a link that opens the video at that second. */
export const momentsToMarkdown = (id, moments) =>
    moments.map(({ s, label }) => `- ${formatTime(s)}${label ? ` ${label}` : ''}: ${watchUrl(id, s)}`).join('\n');
