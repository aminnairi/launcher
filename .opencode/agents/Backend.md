# Backend Guidelines (`apps/server`)

## General & Architecture

- Backend project located in [`apps/server`](../../apps/server) within a monorepository.
- Prefer a functional programming style (pure functions, immutable data transformations, explicit dependencies).
- Do not throw exceptions in application code; represent expected failures as typed error values (e.g., discriminated unions / `Result` types) and handle them exhaustively at call sites or boundaries.
- Rely on compile-time type checking to catch unhandled error cases and contract mismatches early, and wrap unexpected external/runtime errors at adapter boundaries.
- When serving frontend static files, keep API/tRPC routes isolated from static asset routing, handle SPA fallback carefully, and prevent path traversal.

## Execution & Commands

- Issue workspace-scoped commands with `npm -w apps/server <COMMAND>` (e.g., typecheck, build, tests).
- Use `docker compose exec node <COMMAND>` when the `node` service is running, or `docker compose run --rm node <COMMAND>` for one-off executions.

## tRPC

- Use tRPC for end-to-end type-safe communication between the backend and the frontend.
- Consult [tRPC `llms.txt`](https://trpc.io/llms.txt) for current API usage, procedures, and error-handling conventions.

## Rolldown

- Use Rolldown to bundle/transpile `apps/server` source code into JavaScript.
- Consult [Rolldown `llms.txt`](https://rolldown.rs/llms.txt) for configuration options and bundling behavior.
