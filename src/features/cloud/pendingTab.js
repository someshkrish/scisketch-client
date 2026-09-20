/**
 * The branded "preparing your slides" page shown in the tab Play opens.
 *
 * The tab has to be opened synchronously inside the click handler (browsers only allow window.open
 * during the click's user activation), long before the export finishes -- so it is an about:blank
 * document we fill in ourselves: self-contained (inline CSS, no framework, no network beyond the
 * logo), instant, and driven from the opener via the small controller returned here.
 */

const LOGO_PATH = '/big%20logo%202.png';

// The popup can't be relied on to fetch the logo itself, so it is loaded here ahead of time and
// embedded inline; the absolute URL is only a fallback if the preload hasn't finished yet.
let logoDataUrl = null;
export function preloadPendingTabAssets() {
    if (logoDataUrl) return;
    fetch(LOGO_PATH)
        .then((res) => (res.ok ? res.blob() : Promise.reject(new Error('logo'))))
        .then((blob) => new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
        }))
        .then((url) => { logoDataUrl = url; })
        .catch(() => { /* fallback URL is used */ });
}
const STEP_COUNT = 4;

const STYLE = `
:root{--primary:#2D4A3E;--accent:#2F8F6A;--surface:#FAFAF8;--mint:#F2FBF7;--card:#fff;--border:#D9DFDA;--text:#2D4A3E;--muted:#6B7F76;--track:#E6ECE8}
@media (prefers-color-scheme:dark){:root{--surface:#0F1C16;--mint:#16291F;--card:#172A21;--border:#2A4236;--text:#E6F1EB;--muted:#93A89D;--track:#243A2F}}
*{box-sizing:border-box}
html,body{height:100%}
body{margin:0;display:flex;align-items:center;justify-content:center;padding:24px;color:var(--text);
 font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
 background:radial-gradient(900px 480px at 50% -8%,var(--mint),transparent 70%),var(--surface)}
.card{width:min(460px,100%);background:var(--card);border:1px solid var(--border);border-radius:24px;padding:36px 32px 26px;
 box-shadow:0 24px 70px rgba(45,74,62,.12);text-align:center}
.logo{height:38px;width:auto;margin:0 auto 34px;display:block}
@media (prefers-color-scheme:dark){.logo{background:#fff;padding:8px 16px;border-radius:12px;box-sizing:content-box}}
.deck{position:relative;width:148px;height:96px;margin:0 auto 26px}
.slide{position:absolute;inset:0;border-radius:12px;background:var(--card);border:1.5px solid var(--border)}
.s1{transform:translate(-16px,-8px) rotate(-7deg);opacity:.5;animation:float1 3.6s ease-in-out infinite}
.s2{transform:translate(16px,-4px) rotate(6deg);opacity:.75;animation:float2 3.6s ease-in-out infinite}
.s3{padding:14px 14px;display:flex;flex-direction:column;gap:9px;box-shadow:0 10px 26px rgba(45,74,62,.16);animation:float3 3.6s ease-in-out infinite}
.bar{height:9px;border-radius:5px;background:linear-gradient(90deg,var(--track) 25%,rgba(47,143,106,.35) 50%,var(--track) 75%);background-size:220% 100%;animation:shimmer 1.6s linear infinite}
.bar.w1{width:62%}.bar.w2{width:92%}.bar.w3{width:78%}
.pic{margin-top:auto;height:26px;border-radius:7px;background:var(--mint);border:1px dashed var(--accent);opacity:.8}
h1{font-size:21px;line-height:1.25;margin:0 0 8px;font-weight:700;letter-spacing:-.01em}
p.msg{margin:0 auto 22px;max-width:340px;font-size:14px;line-height:1.55;color:var(--muted)}
ol{list-style:none;margin:0 0 20px;padding:14px 16px;text-align:left;border-radius:14px;background:var(--mint);border:1px solid var(--border)}
li{display:flex;align-items:center;gap:11px;padding:7px 0;font-size:13.5px;color:var(--muted);transition:color .25s}
li .ico{flex:0 0 18px;width:18px;height:18px;border-radius:50%;border:2px solid var(--border);position:relative;transition:all .25s}
li[data-state=active]{color:var(--text);font-weight:600}
li[data-state=active] .ico{border-color:var(--track);border-top-color:var(--accent);animation:spin .8s linear infinite}
li[data-state=done]{color:var(--text)}
li[data-state=done] .ico{background:var(--accent);border-color:var(--accent)}
li[data-state=done] .ico::after{content:"";position:absolute;left:4.5px;top:1.5px;width:4px;height:8px;border:solid #fff;border-width:0 2px 2px 0;transform:rotate(45deg)}
.hint{margin:0;font-size:12px;color:var(--muted)}
@keyframes float1{0%,100%{transform:translate(-16px,-8px) rotate(-7deg)}50%{transform:translate(-18px,-13px) rotate(-8deg)}}
@keyframes float2{0%,100%{transform:translate(16px,-4px) rotate(6deg)}50%{transform:translate(18px,-9px) rotate(7deg)}}
@keyframes float3{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
@keyframes shimmer{to{background-position:-220% 0}}
@keyframes spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
`;

function skeleton(locale, logoUrl) {
    const steps = Array.from({ length: STEP_COUNT }, (_, i) =>
        `<li id="step${i}" data-state="pending"><span class="ico"></span><span class="label"></span></li>`).join('');
    return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title></title><style>${STYLE}</style></head>
<body><main class="card" role="status" aria-live="polite">
<img class="logo" src="${logoUrl}" alt="SciSketch">
<div class="deck" aria-hidden="true"><div class="slide s1"></div><div class="slide s2"></div>
<div class="slide s3"><div class="bar w1"></div><div class="bar w2"></div><div class="bar w3"></div><div class="pic"></div></div></div>
<h1 id="heading"></h1><p class="msg" id="message"></p><ol>${steps}</ol><p class="hint" id="hint"></p>
</main></body></html>`;
}

const NOOP = { setStage() {}, setMessage() {}, navigate() {}, close() {}, isOpen: () => false };

/**
 * texts: { title, heading, message, steps: [4 strings], hint }; returns null if the browser blocked the tab.
 * Stage semantics: steps before `stage` are done, `stage` is in progress, later ones pending
 * (stage === steps.length marks everything done).
 */
export function openPendingTab(texts, locale = 'en') {
    const tab = window.open('', '_blank');
    if (!tab) return null;

    let doc;
    try {
        tab.opener = null;
        doc = tab.document;
        doc.open();
        doc.write(skeleton(locale, logoDataUrl || `${window.location.origin}${LOGO_PATH}`));
        doc.close();
    } catch {
        // Tab isn't scriptable; it can still be navigated later.
        return { ...NOOP, close: () => tab.close(), navigate: (url) => { tab.location.href = url; }, isOpen: () => !tab.closed };
    }

    const setText = (id, text) => { const el = doc.getElementById(id); if (el) el.textContent = text; };
    doc.title = texts.title;
    setText('heading', texts.heading);
    setText('message', texts.message);
    setText('hint', texts.hint);
    texts.steps.forEach((label, i) => {
        const el = doc.getElementById(`step${i}`);
        if (el) el.querySelector('.label').textContent = label;
    });

    return {
        setStage(stage) {
            if (tab.closed) return;
            for (let i = 0; i < STEP_COUNT; i += 1) {
                const el = doc.getElementById(`step${i}`);
                if (el) el.dataset.state = i < stage ? 'done' : i === stage ? 'active' : 'pending';
            }
        },
        setMessage(text) { if (!tab.closed) setText('message', text); },
        navigate(url) { tab.location.href = url; },
        close() { if (!tab.closed) tab.close(); },
        isOpen: () => !tab.closed,
    };
}
