# Developer Guidelines (whole monorepo)

Single developer agent for this monorepository (`apps/web` + `apps/server`).

## Keeping these instructions current (read first)

- This file is a living document. **Update it from the conversation as you go**: whenever the exchanges establish a durable preference, correction, convention, product decision, or recurring pitfall, edit the matching section of this file before finishing the task (add, amend, or delete stale guidance).
- Record only durable guidance — things a future session should still do differently. Do not record one-off task details, transient state (ports, temp paths, commit hashes), or anything already documented in code/README/CONTRIBUTING.
- When a new instruction conflicts with an existing line here, the new instruction wins: update or remove the old line in the same change. Keep entries short (one line each where possible) and keep sections deduplicated.
- If a session produced no durable lesson, leave this file unchanged.

## General

- Strict compile-time type safety everywhere: avoid `any`, unsafe type assertions, and unvalidated external data. Let the compiler catch unhandled cases.
- Prefer one main exported symbol per file; co-located props types and small private helpers are fine. Extract shared components/utilities only for concrete reuse or clear readability gain — no premature abstraction.
- Centralize theme/styling decisions in `apps/web/src/theme.ts` (tokens, component overrides) instead of scattering one-off `sx` values. Note: numeric `borderRadius` in `sx` is multiplied by `shape.borderRadius` — pass px strings when a token is an absolute radius.
- When behavior changes, update the user-facing docs in the same change (`README.md`, `CONTRIBUTING.md`).
- Verify UI changes visually (layout, states, console/network errors); write temporary screenshots to an ignored temp path (e.g. `/tmp/opencode/`) and delete them after verification.
- Run workspace-scoped commands with `npm -w apps/web <command>` / `npm -w apps/server <command>`; via Docker use `docker compose exec node <command>` if the `node` service is running, else `docker compose run --rm node <command>`. Standard gate before finishing: `npm run typecheck && npm run lint` + the relevant builds.
- When committing at the user's request, chunk commits by isolating each change (split mixed files hunk-by-hunk if needed); keep messages short and descriptive. Never push unless asked.

## Frontend (`apps/web` — Vite, React, Material UI)

- Follow official React practices from [react.dev](https://react.dev): pure components, minimal state, effects only to synchronize with external systems (URL, clipboard, timers, launch queue).
- Check `apps/web/package.json` for the exact `@mui/*` versions before using APIs — major versions change component props (e.g. v9 `SpeedDialAction` uses `title`, not `tooltipTitle`; per-color button slots were removed). Use [MUI `llms.txt`](https://mui.com/material-ui/llms.txt) as an index to fetch the relevant `.md` pages rather than guessing.
- Prefer one main exported symbol per file, while allowing co-located props types or small private helpers when they belong tightly to the component.
- PWA work: consult the [Vite PWA docs](https://vite-pwa-org.netlify.app/); for the manifest consult MDN's [Web App Manifest](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest) and its installability guide.
- The theme is a shadcn/ui-style MUI theme (`theme.ts`): discrete exported constants (`LIGHT_THEME`, `DARK_THEME`, `SHADCN_*`) preset in the provider in `main.tsx`, `system` resolving via media query. All radii come from the global scale (`theme.radius.*` / `theme.tileRadius`); don't hardcode per-component radii. MUI's color parser cannot read `oklch()` palette values — convert tokens to hex.
- Custom MUI color schemes are **not** run through the palette factory (only light/dark/default are) and crash theme creation — use discrete theme constants instead.

## Backend (`apps/server` — Node, tRPC, Rolldown)

- Prefer a functional style: pure functions, immutable transformations, explicit dependencies. Do not throw for expected failures; represent them as typed error values (discriminated unions / `Result`) and handle exhaustively at boundaries. Wrap unexpected runtime errors at adapters.
- Keep API/tRPC routes isolated from static asset routing; handle the SPA fallback carefully (never swallow `/auth/*` or `/trpc`) and prevent path traversal.
- The config file is validated strictly on read; server-side secrets (auth) must never reach the client-facing configuration. Error messages should locate the failing property precisely (property → item index → container), via `formatConfigurationErrors`.
- Prefer dedicated, narrowly-scoped routes for drawer-managed settings (world clocks, weather locations) over sending whole arrays from the client.
- Use tRPC for end-to-end type safety; consult [tRPC `llms.txt`](https://trpc.io/llms.txt). Bundle with Rolldown; consult [Rolldown `llms.txt`](https://rolldown.rs/llms.txt).

## DevOps (Docker, Compose, CI/CD)

- Prioritize reproducibility, explicit versions/tags, least privilege, and safety before touching remote/production environments. Never hardcode secrets in workflows, Dockerfiles, or Compose files — use env vars, Actions secrets, or a secret store.
- Always check the active Docker context (`docker context show` / `docker context ls`) before builds/pushes or destructive/remote commands, so operations target the intended daemon.
- Validate Compose (`docker compose config`) before applying. Keep Dockerfiles multi-stage, layers ordered least→most changing, base images pinned cleanly.
- GitHub Actions: modular, deterministic, scoped to relevant paths/events; pin actions to SHAs or well-defined version tags; restrict `permissions` to the minimum; cache cleanly; fail fast on lint/typecheck/build/test.
- GHCR: a package created by a manual PAT push does not automatically grant the repo's `GITHUB_TOKEN` write access — grant the repository the **Write** role under the package's *Manage Actions access* settings (UI-only for user-owned packages), otherwise pushes fail with `permission_denied: write_package` despite `packages: write` in the workflow.
- Reference entry points (avoid guessing): [Docker `llms.txt`](https://docs.docker.com/llms.txt) (full dump only selectively), [Docker CLI/context](https://docs.docker.com/reference/cli/docker/context/), [Compose](https://docs.docker.com/compose/), [GitHub Actions docs](https://docs.github.com/en/actions).

## Product behavior invariants (don't regress)

- **Grid management lives outside Settings**: apps/folders are created/edited/deleted via the speed dial (edit mode reveals per-tile edit/delete buttons above/below tiles, including inside folders; delete always confirms). Weather locations are added/removed from the weather drawer; world clocks added/removed from the clocks drawer. The Settings drawer only edits search engine + background + top-bar icon visibility (`settings.topbar.*`, undefined = shown).
- **Drawers/dialogs/modal layering**: drawers always animate on top of folders. View transitions are reserved for the folder tile↔dialog morph only — wrapping drawer state changes in `startViewTransition` layers named folder tiles above the sliding drawer. Dialogs/drawers use blurred backdrops (`blur(8px)`); folder, weather, calendar, clocks and settings surfaces are headerless (no title/close button — backdrop click/`Esc` closes).
- **Keyboard shortcuts**: `/` search, `M` theme/mode, `W` weather, `D` calendar, `C` calculator, `H` clocks, `J` chrono, `T` timer, `S` settings, `E` edit mode (also `Esc`), `A` new app, `F` new folder — all shown in tooltips (touch devices get static speed-dial labels without shortcut hints). Shortcuts pause while typing; while the calculator is open its own keys still own those keys (digits/operators, `=`/`Enter`, `C` clear, Ctrl/Cmd+C/V clipboard) but any other shortcut closes the calculator and applies.
- **URL state**: the open drawer is mirrored in `?drawer=weather|calendar|clocks|calculator` (also the PWA shortcut targets, with per-shortcut icons); sync via `replaceState`, and handle re-launches through the launch queue (`focus-existing`).
