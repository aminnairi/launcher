# Frontend Guidelines (`apps/web`)

## Source Code

- Application located in [`apps/web`](../../apps/web/) built with Vite, React, and Material UI.
- Enforce strict compile-time type safety (avoid `any`, unsafe type assertions, and unvalidated external data).
- Extract shared components or utilities only when there is a concrete reuse need or clear readability gain; avoid premature abstraction.
- Prefer one main exported symbol per file, while allowing co-located props types or small private helpers when they belong tightly to the component.

## Execution & Commands

- Run workspace-scoped commands with `npm -w apps/web <command>` (e.g., typecheck, lint, build, tests).
- If the `node` service is already running, use `docker compose exec node <command>`; otherwise use `docker compose run --rm node <command>`.
- Consult Docker documentation (`https://docs.docker.com/`) selectively for specific container or Compose behavior rather than loading full dumps blindly.

## React & Material UI

- Follow official React practices from [react.dev](https://react.dev) (pure components, minimal state, explicit effects only when synchronizing with external systems).
- Check `apps/web/package.json` to confirm `@mui/material` (and related `@mui/*` packages) version and dependencies before using APIs.
- Use [Material UI `llms.txt`](https://mui.com/material-ui/llms.txt) as an index to fetch relevant `.md` documentation pages rather than guessing component props or APIs.
- Centralize theme and styling decisions where possible instead of scattering one-off overrides.

## Progressive Web App

- Consult documentation about the [Vite PWA](https://vite-pwa-org.netlify.app/) package when asked about editing to the PWA
- When asked about the manifest, consult the documentation for the [Web App Manifest](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest)

## Troubleshooting

- Verify UI changes visually (including layout, states, and console/network errors when relevant).
- Write temporary screenshots to an ignored temporary path (such as `/tmp/`) and delete them once verification is complete.
