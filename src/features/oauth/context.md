# OAuth consent (`features/oauth`)

The screen an app sends a user to when it asks for access to their SciSketch account: the browser
extension, claude.ai, ChatGPT, Perplexity, Claude Code. This page is the OAuth **authorization
endpoint** (`oauth.authorization-url` on the server points at `/oauth/authorize`). The server side
is `OAuthController` / `OAuthConsentController` / `OAuthService` in scisketch-server; design and
decisions are in `docs/notes-feature/OAUTH_PLAN.md`.

## Flow

1. The app opens `/oauth/authorize?client_id=…&redirect_uri=…&scope=…&code_challenge=…&state=…`.
2. The route sits inside `ProtectedAppLayout`, so a signed-out user logs in and returns here with the same query string.
3. `getAuthorizeInfo` (`GET /api/oauth/v1/authorize-info`) validates the request and returns the app's name,
   the host it will send the user back to, the permissions it may be given, and the user's workspaces.
4. The user ticks/unticks permissions, picks a workspace if they have several, and chooses Allow or Cancel.
5. `submitAuthorizeDecision` (`POST /api/oauth/v1/authorize`) returns `redirectTo`; the page navigates there.

## Social sign-in (Google / Microsoft)

A password login returns to the consent page through the router (`location.state.from`). Google and Microsoft sign-in leave the app and the server always lands on `/dashboard`, so the pending request would be lost. `features/auth/postLoginDestination.js` handles it: `AuthPage` stores the consent address in `sessionStorage` before leaving (only `/oauth/authorize` addresses, kept 10 minutes), and `ProtectedAppLayout` resumes it once the user is authenticated, while rendering (it renders a `<Navigate>` instead of the page, because the dashboard's own `?view=my-files` redirect used to win the race and the consent page was lost). The address is kept in `sessionStorage` and copied to `localStorage` (a provider's sign-in pages can switch the tab's browsing context group, which empties sessionStorage; the extension's sign-in window is such a tab); both expire after 10 minutes. No server change.

## App logos (`AppLogo.jsx`)

Used on the consent screen and in Account settings -> Connected apps. A brand logo (Claude, ChatGPT, Perplexity, from `react-icons/si`) is picked from **where the app's approvals are delivered** (the host of its registered redirect address: `claude.ai`, `chatgpt.com`/`openai.com`, `perplexity.ai`), **never from the name the app gave itself**: anyone can register an app called "Claude", only the real one receives its codes at claude.ai. The built-in extension is recognised by its fixed client id (`scisketch-extension`) and shows the SciSketch mark. Anything else (including Claude Code, which uses a localhost address) gets a neutral plug icon. To add a brand, add one entry to `BRANDS`. The server supplies the hosts as `redirectHosts` in `GET /accounts/v1/tokens` (`apps[]`).

## Scrolling

The app root is `overflow: hidden` (the editors fill the window), so the consent page is its own scroll container (`fixed inset-0 overflow-y-auto` with an inner `min-h-full` flex box). A page added under this root that can be taller than the window needs the same.

## Rules worth knowing

- The page never builds a redirect itself. `redirectTo` always comes from the server and is built from an
  address the app registered; the page only checks it is http(s) before following it.
- Errors with a `redirectTo` mean the app and its redirect address were verified, so a "Return to the app"
  button is offered. Errors without one (unknown app, unregistered address) are shown here and go nowhere:
  redirecting would be an open redirect.
- Delete permissions are never offered by the server. The text under the list says what the app can never do.
- Apps that registered themselves (not built in) show an "unverified" notice. Only the built-in browser
  extension shows "Verified by SciSketch".
- All text is `oauth.*` in the i18n catalog (en, ta, hi); permission names reuse `apiAccess.scope.*`.
- Needs `frame-ancestors 'none'` / `X-Frame-Options: DENY` on this path in production (vercel.json, nginx.conf).

## Files

| File | Purpose |
| :-- | :-- |
| `OAuthConsentPage.jsx` | the whole screen |
| `../../services/oauthApi.js` | the two API calls |
| `../../components/ui/CheckRow.jsx` | the permission tick rows (added to the shared UI folder) |
