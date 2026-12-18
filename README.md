# launcher

**Your apps, one beautiful home screen away — a mobile-style launcher for the web, with folders, live weather, world clocks, calendar, calculator and secure sign-in.**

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
- **Speed dial** — bottom-right `+` button to add a new app or folder (dialog form, saved to the server), or enter edit mode: every app/folder (also inside folders) gets edit/delete buttons (delete asks for confirmation), and the dial becomes a red ✕ — or press `Esc` — to stop editing. Tile titles sit above their icons
- **Live top bar** — localized clock (click → world-clock drawer), short date (click → calendar drawer), weather, online/battery status, shadcn themes (light/dark/auto)
- **Weather** — current position (fallback: configured location), condition icon + temperature, right drawer with feels-like, humidity, wind, precipitation, hourly **rain forecast** and 7-day forecast
- **World clocks** — defined in settings; click the hours to open the left drawer (Paris, Tokyo, Tunisia, …)
- **Calendar** — top drawer with a navigable date picker, localized via your browser language, with a **Today** button (press `D` or open it from the System folder)
- **Calculator** — bottom drawer with a basic four-function calculator (`+`, `-`, `×`, `÷`, `%`, `±`, backspace); press `C` or open it from the System folder
- **Search** — press `/` to turn the app bar into a search field filtering apps and folders; Enter with no match opens your configured search engine
- **Background** — random Unsplash mountain photo (or your own image URL), optionally blurred, configured in settings
- **PWA** — installable, offline-capable shell; a non-dismissable **“New Version”** dialog appears when an update is ready
- **OIDC sign-in** — optional; secure server-side login page shown instead of the apps when signed out
- **Themes** — a full shadcn/ui-style theme (matched to shadcn’s neutral tokens, radius and component dimensions) in light, dark and system-auto variants; toggle button (or press `M`) cycles them, persisted in your browser
- **Battery & connectivity indicators** — charge level/charging state and online/offline status at a glance

## 🚀 Getting started

The easiest way to run Launcher is the published Docker image — no build step needed.

First, create your `compose.yaml` (if you don't already have one) with roughly this content:

```yaml
services:
  launcher:
    container_name: launcher
    restart: unless-stopped
    image: ghcr.io/aminnairi/launcher:latest
    ports:
      - "8000:8000"
    volumes:
      - ./config.json:/home/node/apps/server/config.json
```

Then pull and start it:

```bash
docker compose pull   # download ghcr.io/aminnairi/launcher:latest
docker compose up -d  # start it (uses ./compose.yaml)
```

Then open **http://localhost:8000**.

To update later:

```bash
docker compose pull && docker compose up -d
```

Prefer plain Docker without Compose?

```bash
docker run -d --name launcher -p 8000:8000 -v "$PWD/config.json:/home/node/apps/server/config.json" ghcr.io/aminnairi/launcher:latest
```

> The image is published as `ghcr.io/aminnairi/launcher:latest`. To build it locally instead — see [CONTRIBUTING.md](CONTRIBUTING.md#docker--production-build).

Your configuration (`./config.json`) is mounted read-write into the container by both examples above, so you can change apps and settings without rebuilding — reload the page to apply, and in-app edits (Settings, speed dial, clocks/weather drawers) persist into it. Remove the volume mount entirely to use the example configuration baked into the image as the default (changes then persist only for the container's lifetime).

## ⚙️ Configuration

Everything is driven by **`apps/server/config.json`** (see `apps/server/config.example.json` for an annotated template, and [CONTRIBUTING.md](CONTRIBUTING.md) for the full schema reference).

```jsonc
{
  "settings": {
    "searchEngine": "https://duckduckgo.com/?q={query}",
    "background": {
      "image": "https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1920&q=80",
      "blur": true
    },
    "weather": [
      {
        "latitude": 48.8566,
        "longitude": 2.3522,
        "label": "Paris"
      },
      {
        "latitude": 35.6762,
        "longitude": 139.6503,
        "label": "Tokyo"
      }
    ],
    "clocks": [
      {
        "name": "Paris",
        "timeZone": "Europe/Paris"
      },
      {
        "name": "Tokyo",
        "timeZone": "Asia/Tokyo"
      },
      {
        "name": "Tunisia",
        "timeZone": "Africa/Tunis"
      }
    ],
    "auth": {
      // optional — omit to disable login; "oidc" (below) or "local" (email/password)
      "type": "oidc",
      "issuer": "https://accounts.google.com",
      "redirectUri": "http://localhost:8000/auth/callback",
      "clientId": "…",
      "scope": "openid profile email",
      "label": "Sign in"
    }
  },
  "applications": [
    {
      "name": "Visual Studio Code",
      "icon": "https://www.google.com/s2/favicons?domain=vscode.dev&sz=128",
      "url": "https://vscode.dev"
    },
    {
      "type": "folder",
      "name": "Google",
      "applications": [
        {
          "name": "Mail",
          "icon": "https://www.google.com/s2/favicons?domain=mail.google.com&sz=128",
          "url": "https://mail.google.com"
        }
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
| `settings.searchEngine` | URL template with `{query}` opened on Enter when nothing matches |
| `settings.background.image` | Optional background image URL (default: random Unsplash mountain) |
| `settings.background.blur` | Blur the background (`true`/`false` ) |
| `settings.weather[]` | Weather locations (`latitude`/`longitude`/`label`), shown as collapsibles in the weather drawer — a single object also works (browser geolocation is prepended when granted) |
| `settings.clocks[]` | World clocks shown in the clocks drawer (`name` + IANA `timeZone`) |
| `settings.auth` | `"oidc"` registration (register `<origin>/auth/callback` with your provider) or `"local"` with `email` + `password`; omit both to disable login. Legacy `settings.oidc` still works |
| System folder | Always-present **System** folder tile containing the **Settings**, **Weather**, **Calendar**, **Clocks** and **Calculator** system apps, plus an **Install app** tile last while the launcher isn't installed yet (triggers the browser's install prompt; disappears once installed); opening Settings shows the live settings editor (search engine, background, top-bar icons) that writes back to `config.json` on save and **cannot** change authentication; weather locations are added from the weather drawer and world clocks from the clocks drawer (add/remove there too). Apps and folders are managed with the speed dial (bottom-right): **New app** / **New folder** open a creation dialog, and **Edit mode** reveals a delete button under every app/folder (including inside folders, with confirmation); the red ✕ stops edit mode |

The file is validated on the server: if it doesn't match the expected shape, the error banner in the app (and the server log) explains exactly what's wrong — fix the file and reload, no restart needed.

Environment variables you can set on the container: `PORT`, and `OIDC_ISSUER` / `OIDC_CLIENT_ID` / `OIDC_CLIENT_SECRET` / `OIDC_SCOPE` / `OIDC_LABEL` to override `settings.oidc` without editing the file.

## ⌨️ Shortcuts & interactions

| Input | Action |
|---|---|
| `/` | Open the search bar (filters apps/folders live) |
| `Esc` | Close search / clear the term; exit edit mode; close the open drawer/dialog (incl. the calculator) |
| `Enter` (in search, with matches) | Open/activate the first match (a folder opens; a built-in app opens its drawer; a plain app opens its URL) |
| `Enter` (in search, no matches) | Search the web with the configured search engine |
| `Enter` (in a dialog form) | Submit: create the app/folder, add a world clock, or add a weather location |
| `M` | Cycle theme/mode: shadcn light → shadcn dark → system (auto) |
| `U` / `C` (new-version dialog, desktop only) | Update now (skip waiting) / cancel the pending update until the next reload |
| Click hours | World-clocks drawer (left) |
| Click date | Calendar drawer (top) |
| Click weather | Weather details drawer (right) |
| Swipe right / left / up (home screen) | Open the clocks (left) / weather (right) / calculator (bottom) drawer; swipe down does nothing (avoids pull-to-refresh) |
| Swipe left / right / down / up | Close the clocks / weather / calculator / calendar drawer respectively (inverse of its opening direction); a right-to-left swipe on the Settings drawer itself closes Settings |
| `W` | Toggle weather drawer |
| `A` | New app (creation dialog, like the speed dial) |
| `F` | New folder (creation dialog, like the speed dial) |
| `E` | Toggle edit mode (per-tile edit/delete buttons; `Esc` also exits) |
| `C` | Toggle calculator drawer (system app); while the calculator is open, `C` clears it instead |
| `D` | Toggle calendar drawer (system app) |
| `?drawer=weather\|calendar\|clocks\|chrono\|timer\|calculator` URL | Open that drawer/tab on load (`chrono`/`timer` open the clocks drawer on that tab); the parameter is kept in sync as drawers/tabs change. The installed PWA's long-press shortcuts target `calculator`, `calendar`, `clocks` and `weather` |
| `H` | Toggle the Clocks tab (focuses it when the drawer is open on Chrono/Timer; closes the drawer when already on Clocks) |
| `J` | Toggle Chrono (stopwatch tab of the clocks drawer) |
| `T` | Toggle Timer tab of the clocks drawer |
| `S` | Toggle settings drawer |
| `0`–`9`, `.`, `+`, `-`, `*`/`x`, `/`, `%` (calculator open) | Calculator input: digits, decimal point, operators, percent |
| `Enter` / `=` (calculator open) | Calculate |
| `Backspace` (calculator open) | Delete the last digit |
| `Ctrl`/`Cmd` + `C` / `V` (calculator open) | Copy the display / paste a number from the clipboard |
| `Space` / `Enter` (timer wheel focused) | Start the timer (resume when paused) |
| `↑` / `↓` (timer wheel focused), mouse wheel, touch drag | Scroll the focused timer wheel (hours/minutes/seconds) |

Letter shortcuts pause while typing in a text field. While the calculator is open, its own keys above keep working; any other shortcut closes the calculator and applies.

## 🔒 Sign-in (OIDC, optional)

If an auth method is configured (`settings.auth` — or legacy `settings.oidc`), Launcher shows a login page instead of the apps and sign-in runs entirely on the server (OIDC Authorization Code + PKCE, or local email/password verification; httpOnly session cookie — secrets never reach the browser). Register `<your-origin>/auth/callback` as a redirect URI with your OIDC provider. Omit auth configuration and no login is required. For quick local testing you can point OIDC at [oidcmock.dev](https://oidcmock.dev).

## ❓ Troubleshooting

- **“Login failed: token exchange failed (400)”** — authorization codes are single-use: start a fresh sign-in. On oidcmock.dev also make sure the *client_secret* field on its authorize page matches your settings (`test-client-secret`); the server log (`[oidc] …`) shows the provider's exact error.
- **Stuck loading / flashing** — accept the *New Version* update prompt (or hard-reload) so the current service worker takes over; sessions reset when the server restarts, sending you through login once more.
- **Config errors** — the in-app banner and server log describe each mismatch in plain language; fix `config.json` and reload.

---

Development, architecture, and building images from source live in [CONTRIBUTING.md](CONTRIBUTING.md).
