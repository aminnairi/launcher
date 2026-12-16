# @aminnairi/launcher

**Your apps, one beautiful home screen away — a mobile-style launcher for the web, with folders, live weather, world clocks, calendar and secure sign-in.**

<p align="center">
  <img src="docs/screenshots/desktop.png" alt="Launcher desktop view" width="100%">
</p>

<p align="center">
  <img src="docs/screenshots/mobile-home.png" alt="Launcher on mobile" width="300">
  <img src="docs/screenshots/mobile-login.png" alt="Launcher login page on mobile" width="300">
</p>

## ✨ Features

- **Mobile-style launcher grid** — apps as rounded-square tiles (real icon URLs), 4 columns × N rows, with haptic feedback on tap
- **Folders** — group apps into a folder tile (mini 2×2 preview); opens with a zoom animation over a blurred backdrop (one nesting level)
- **Live top bar** — localized clock (click → world-clock drawer), short date (click → calendar drawer), weather, online/battery status, dark/light theme
- **Weather (Open-Meteo)** — current position (fallback: configured location), condition icon + temperature, right drawer with feels-like, humidity, wind, precipitation, hourly **rain forecast** and 7-day forecast
- **World clocks** — defined in settings; click the hours to open the left drawer (Paris, Tokyo, Tunisia, …)
- **Calendar** — top drawer with a month/year-navigable date picker, localized via the navigator's locale, with a **Today** button
- **Search** — press `/` to turn the app bar into a search field filtering apps and folders; Enter with no match opens your configured search engine
- **Background** — random Unsplash mountain photo (or your own image URL), optionally blurred, configured in settings
- **PWA** — installable, offline-capable shell; a non-dismissable **“New Version”** dialog appears when an update is ready (service-worker `prompt` mode)
- **OIDC sign-in (server-side)** — optional; Authorization Code + PKCE handled by the server, httpOnly session cookie, login page shown instead of the apps when signed out
- **Dark/light themes** — MUI color schemes, toggle button (or press `T`), system-auto mode (`BrightnessAuto`), persisted in the browser
- **Battery & connectivity indicators** — Battery API (support-detected) for level/charging; online check via Google's 1×1 pixel + Network Information API when available

## 🚀 Quick start

### Prerequisites

- Node.js (latest) and npm — or Docker

### Run locally (compile + serve)

```bash
npm install
npm run build     # server (Rolldown) + web (Vite/PWA)
npm run start     # serves the app + tRPC on http://localhost:8000
```

For development (watch builds):

```bash
npm run dev       # server watch + web compile watch → http://localhost:8000
```

> The web app is **compile-only**: there is no Vite dev server. The server (`apps/server`) serves the built files from `apps/web/dist` with SPA fallback, and also serves tRPC under `/trpc`.

### Docker — development

A `development` stage (latest Node, `node` user, `/home/node` workdir) with the whole project bind-mounted:

```bash
docker compose up            # tty/stdin open, port 8000
docker compose exec node sh  # inside the container:
npm install                  # once
npm run dev
```

### Docker — production build

Multi-stage build (`build` → lean `production` runtime with only the bundled server + static web build):

```bash
docker compose -f compose.build.yaml up --build
# → http://localhost:8000
```

`compose.build.yaml` bind-mounts your `apps/server/config.json` (read-only) so configuration stays outside the image; remove that mount to use the baked-in default.

## ⚙️ Configuration

Everything is driven by **`apps/server/config.json`** (see `apps/server/config.example.json` for an annotated template). The file is validated with a descriptive Zod schema at startup and on every request — mismatches are reported with the field path and an explanation (server log + in-app error banner), and fixing the file takes effect without a restart.

```jsonc
{
  "settings": {
    "searchEngine": "https://duckduckgo.com/?q={query}",
    "background": { "blur": true },               // image omitted → random Unsplash mountain
    "weather":    { "latitude": 48.8566, "longitude": 2.3522, "label": "Paris" },
    "clocks": [
      { "name": "Paris",   "timeZone": "Europe/Paris" },
      { "name": "Tokyo",   "timeZone": "Asia/Tokyo" },
      { "name": "Tunisia", "timeZone": "Africa/Tunis" }
    ],
    "oidc": {                                      // optional — omit to disable login
      "issuer": "https://accounts.google.com",
      "clientId": "…",
      "clientSecret": "…",                          // confidential clients / testing only
      "scope": "openid profile email",
      "label": "Sign in"
    }
  },
  "applications": [
    { "name": "Visual Studio Code", "icon": "https://www.google.com/s2/favicons?domain=vscode.dev&sz=128", "url": "https://vscode.dev" },
    {
      "type": "folder",
      "name": "Google",
      "icon": "https://www.google.com/s2/favicons?domain=drive.google.com&sz=128",
      "applications": [
        { "name": "Mail", "icon": "https://www.google.com/s2/favicons?domain=mail.google.com&sz=128", "url": "https://mail.google.com" }
      ]
    }
  ]
}
```

| Field | Meaning |
|---|---|
| `applications[]` | Grid entries: apps or folders (one level deep maximum) |
| `… .name` | Display name (non-empty string) |
| `… .icon` | Absolute `http(s)` **URL of the real icon image** |
| `… .url` | Absolute `http(s)` URL opened on click (apps only) |
| `… .type: "folder"` | Folder grouping nested `applications` (apps only inside) |
| `settings.searchEngine` | URL template with `{query}` opened on Enter when nothing matches (default Google) |
| `settings.background.image` | Optional background image URL (default: random Unsplash mountain) |
| `settings.background.blur` | Blur the background (`true`/`false`, default `false`) |
| `settings.weather.lat/lng/label` | Location for weather (browser geolocation overrides it when granted) |
| `settings.clocks[]` | World clocks shown in the clocks drawer (`name` + IANA `timeZone`) |
| `settings.oidc.*` | OIDC registration; register `<origin>/auth/callback` with your provider |

Environment variables: `CONFIG_PATH` (config file location), `PORT`/`HOST` (server), `WEB_DIST_PATH` (built web directory), and `OIDC_ISSUER` / `OIDC_CLIENT_ID` / `OIDC_CLIENT_SECRET` / `OIDC_SCOPE` / `OIDC_LABEL` to override `settings.oidc` from the environment (handy in containers).

## ⌨️ Shortcuts & interactions

| Input | Action |
|---|---|
| `/` | Open the search bar (filters apps/folders live) |
| `Esc` | Close search / clear the term |
| `Enter` (no matches) | Search the web with the configured search engine |
| `T` | Cycle theme: light → dark → system |
| Click hours | World-clocks drawer (left) |
| Click date | Calendar drawer (top) |
| Click weather | Weather details drawer (right) |

## 🧱 Architecture

```
apps/
  web/      Vite + React + TypeScript + MUI (PWA) — compile-only static build
  server/   Node + Rolldown bundle — static SPA serving + tRPC + OIDC (server-side)
config.json └─ validated Zod schema (settings, apps, folders, OIDC, …)
```

- **Client** fetches its configuration from the server via **tRPC** on every load and renders the launcher grid; the built app is served by the server itself (SPA fallback, `/auth/*` and `/trpc/*` excluded from the fallback)
- **Server** bundles to a single self-contained file (Node builtins only), validates `config.json`, serves `/trpc/configuration` and `/trpc/auth.me`, and runs the OIDC authorization-code flow (`/auth/login` → `/auth/callback` → `/auth/logout`) with an httpOnly session cookie. The client secret never leaves the server
- **PWA** (`vite-plugin-pwa`, `prompt` mode): precached shell, and a non-dismissable update dialog when a new service worker is waiting

## 📜 Scripts

```bash
npm run dev          # server watch + web compile watch (http://localhost:8000)
npm run dev:server   # server only
npm run dev:web      # web compile watch only (vite build --watch)
npm run build        # server (Rolldown) + web (Vite/PWA)
npm run start        # run the production server bundle
npm run lint         # oxlint
npm run typecheck    # strict tsc for web + server
```

## 🔒 Security notes

- OIDC runs **server-side** (PKCE verifier, client secret, and session stay on the server); the browser only receives a sanitized public configuration (`clientSecret` is stripped) and an httpOnly, `SameSite=Lax` session cookie
- For production IdPs prefer a **public client (PKCE, no secret)**; `clientSecret` is intended for confidential testing setups (e.g. oidcmock.dev) and is exposed to the browser in that case — don't ship it for real deployments
- For quick local testing you can point `settings.oidc` at [oidcmock.dev](https://oidcmock.dev) (`clientId: "launcher-dev"`, `clientSecret: "test-client-secret"`)

## 🛠 Troubleshooting

- **“Login failed: token exchange failed (400)”** — authorization codes are single-time use: start a fresh sign-in; on oidcmock also ensure the *client_secret* field on its authorize page matches your settings (`test-client-secret`). The server logs the provider's exact error (`[oidc] …`).
- **Stuck loading / redirect loop** — accept the *New Version* update (or hard-reload) so the current service worker takes over; sessions live in server memory and reset on server restart.
- **Config errors** — the server log and the in-app banner list each mismatch with a plain-language explanation of the expected shape; fix `apps/server/config.json` and reload (no restart needed).
- **Vite plugin/config changes** — restart the watch process (`npm run dev`) after editing `vite.config.ts`; plugins are loaded only at startup.
