# Contributing & architecture

> User documentation lives in [README.md](README.md). This file covers
> development setup, architecture, Docker builds, and internals.

## Architecture

```
apps/
  web/      Vite + React + TypeScript + MUI — compile-only PWA build (dist/)
  server/   Node + Rolldown bundle (single file, builtins only) — SPA static
            serving + tRPC + server-side OIDC flow
config.json └─ apps/server/config.json, validated by a Zod schema
```

- The **web app is compile-only**: `vite build` emits static files into
  `apps/web/dist/`; there is no Vite dev server. The server serves those
  files (SPA fallback, with `/auth/*` and `/trpc/*` excluded from the
  fallback via the PWA `navigateFallbackDenylist`) and tRPC under `/trpc`
  on the same origin (default port **8000**).
- The client fetches `settings` + `applications` from tRPC
  (`configuration` procedure) on every load. Config is re-read and
  re-validated **on each request** (`readConfiguration`), so edits apply
  without a restart; schema mismatches are formatted with field paths and
  human descriptions (`FIELD_DESCRIPTIONS`) and surfaced in the server log
  and the app's error banner. Folders are enforced to **one level deep**
  (schema shape + an explicit raw-JSON guard for a clear error).
- **OIDC runs entirely on the server**: `GET /auth/login` (discovery,
  PKCE verifier/state/nonce in httpOnly cookies) → IdP → `GET /auth/callback`
  (code exchange with optional `client_secret`, userinfo fetch, in-memory
  session + httpOnly `launcher_session` cookie) → `POST /auth/logout`.
  `tRPC auth.me` returns the session user from that cookie. The
  `configuration` procedure **strips `clientSecret`** before responding.
  `settings.oidc` can be overridden by `OIDC_ISSUER` / `OIDC_CLIENT_ID` /
  `OIDC_CLIENT_SECRET` / `OIDC_SCOPE` / `OIDC_LABEL` environment variables
  (see the env-override block in `apps/server/src/config.ts`).
- **PWA**: `vite-plugin-pwa` with `registerType: 'prompt'`; the update
  dialog (`PwaUpdateDialog`, mounted on every screen — splash, login, app)
  blocks dismissal (outside click/Esc are no-ops) until Update/Cancel.
  The generated SW must not swallow `/auth/*` or `/trpc/*` navigations
  (`navigateFallbackDenylist` in `vite.config.ts`) or the login redirect
  loops against the cached app.

### Monorepo layout

| Path | Package |
|---|---|
| `apps/web` | `@aminnairi/launcher-web` (Vite + React + TS + MUI + PWA) |
| `apps/server` | `@aminnairi/launcher-server` (Rolldown bundle; exports `./router` and `./config` types for the web app) |
| root | `@aminnairi/launcher` (npm workspaces `apps/*`) |

## Development setup

Prerequisites: latest Node.js + npm (or Docker).

```bash
npm install
npm run dev        # server watch (Rolldown + node --watch) + web compile watch
npm run lint       # oxlint over apps/
npm run typecheck  # strict tsc for web (app+node configs) and server
npm run build      # production build of both workspaces
npm run start      # run the built server (serves apps/web/dist on :8000)
```

Notes:

- After editing `vite.config.ts` or adding/removing a Vite plugin, restart
  the watch process — plugins load only at startup. Stale watch processes
  are a common cause of `virtual:*` import errors.
- The server reads `apps/server/config.json` by default (`CONFIG_PATH`
  env var to override); `config.example.json` is the annotated template.
  `config.json` itself is git-ignored and Docker-context-excluded only
  from git, not from the Docker build (the production image bakes a
  default copy in).
- Testing OIDC locally: point `settings.oidc` at
  [oidcmock.dev](https://oidcmock.dev) (`issuer: "https://oidcmock.dev"`,
  `clientId: "launcher-dev"`, `clientSecret: "test-client-secret"` — any
  client id works, there is no registration step; make sure the
  *client_secret* field on its authorize page matches your settings).

## Docker

### Development (`Dockerfile` — `development` stage)

Latest Node, `node` user, `WORKDIR /home/node`, project bind-mounted:

```bash
docker build --target development -t launcher-dev .
docker run -it --rm -p 8000:8000 \
  -v "$PWD:/home/node" -w /home/node launcher-dev \
  sh -c 'npm install && npm run dev'
```

### Production build (`compose.build.yaml`)

Multi-stage `build` → `production` (lean runtime: bundled server + static
web build, `node` user, port 8000):

```bash
docker compose -f compose.build.yaml up --build
docker compose -f compose.build.yaml down
```

### Running the published image (`compose.yaml`)

`compose.yaml` is the end-user file: it pulls
**`ghcr.io/aminnairi/launcher:latest`**, publishes
port 8000, and bind-mounts `./apps/server/config.json` read-write over the
example configuration baked into the image as the default (writable,
because the in-app editors persist into it). Update with
`docker compose pull && docker compose up -d`.

To publish a release image:

```bash
docker build --target production -t ghcr.io/aminnairi/launcher:latest .
docker push ghcr.io/aminnairi/launcher:latest
```

## Configuration schema (reference)

Defined in `apps/server/src/config.ts` (Zod, strict):

- `settings.searchEngine` — URL template containing `{query}`
- `settings.background` — `{ image?: url, blur: boolean }`; omitted
  image ⇒ random Unsplash mountain chosen client-side per load
- `settings.weather` — one location object or an array of them (normalized to an array): `{ latitude ∈ [-90,90], longitude ∈ [-180,180], label }` (all required; no defaults anywhere in settings)
  (Open-Meteo; browser geolocation overrides when granted, settings are the fallback)
- `settings.clocks[]` — `{ name, timeZone (IANA) }` (required, explicit in
  config); clocks are settings-defined only (no UI for adding in the drawer)
- `settings.auth?` — discriminated union: `{ type: "oidc", issuer, redirectUri (verbatim, protocol included), clientId, clientSecret?, scope, label }` or `{ type: "local", email, password }` (legacy `settings.oidc` normalized to the oidc variant; `OIDC_*` env vars override). Secrets/passwords are stripped from the client-facing configuration. The in-app Settings screen (`settings.update` mutation, strict input schema without auth fields) can live-edit search/background/topbar icon visibility (with per-field errors) and persists them to `config.json`, but can never change authentication; apps and folders are created/deleted from the launcher grid's speed dial, weather locations are added from the weather drawer and world clocks added/removed from the clocks drawer — all through dedicated `settings.*` routes sending the full arrays through the same mutation family
- `applications[]` — union of app `{ type: "app" (default), name, icon: url, url }`
  and folder `{ type: "folder", name, applications: app[] }` (folders have no icon)

## Troubleshooting (development)

- **Flashing / redirect loop on login** — usually a stale service worker
  serving the cached SPA for `/auth/*`; ensure the SW denylist is built in,
  accept the update prompt / hard-reload, and check for duplicate server
  processes (`EADDRINUSE` in logs — sessions live in one process's memory).
- **`virtual:pwa-register/*` CORS/protocol errors** — a watch process
  started before `vite-plugin-pwa` was configured; restart it.
- **Token exchange 400s** — codes are single-use; the server logs the
  provider's exact error (`[oidc] token exchange failed …`). For oidcmock,
  align the authorize-page `client_secret` with `settings.oidc.clientSecret`.
