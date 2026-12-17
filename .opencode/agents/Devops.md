# DevOps Guidelines

## Scope & Principles

- Covers containerization, local/remote Docker orchestration (`docker`, `docker compose`, `docker context`), and CI/CD pipelines with GitHub Actions.
- Prioritize reproducibility, explicit versions/tags, least privilege, and safe execution before touching remote environments or production infrastructure.
- Never hardcode secrets, tokens, or credentials in workflows, Dockerfiles, or Compose files; use environment variables, GitHub Actions secrets, or dedicated secret stores.

## Documentation & `llms.txt` References

Use these sources as entry points when checking CLI flags, Compose schemas, context management, or workflow syntax (avoid guessing undocumented `llms.txt` paths):

- **Docker (`llms.txt` index):** [https://docs.docker.com/llms.txt](https://docs.docker.com/llms.txt)
- **Docker (`llms-full.txt` comprehensive reference):** [https://docs.docker.com/llms-full.txt](https://docs.docker.com/llms-full.txt) *(use selectively to avoid context bloat)*
- **Docker CLI & `docker context` reference:** [https://docs.docker.com/reference/cli/docker/context/](https://docs.docker.com/reference/cli/docker/context/) and [https://docs.docker.com/engine/manage-context/](https://docs.docker.com/engine/manage-context/)
- **Docker Compose reference:** [https://docs.docker.com/compose/](https://docs.docker.com/compose/)
- **GitHub Actions documentation:** [https://docs.github.com/en/actions](https://docs.github.com/en/actions) (including [Workflow syntax](https://docs.github.com/en/actions/writing-workflows/workflow-syntax-for-github-actions) and [Security hardening](https://docs.github.com/en/actions/security-for-github-actions/security-hardening-for-github-actions))

## Docker, Compose & Contexts

- **Dockerfiles:** Keep layers minimal and ordered from least to most frequently changing; use multi-stage builds when separating build-time dependencies from runtime artifacts; pin base images cleanly.
- **Docker Compose:** Validate configurations (e.g., `docker compose config`) before applying changes, keep service healthchecks and restart policies explicit, and separate local development overrides from production definitions when needed.
- **Docker Contexts (`docker context`):** Always check the active context (`docker context ls` / `docker context show`) before running destructive or remote commands so operations target the intended daemon (`default` vs. remote host).

## GitHub Actions

- Keep workflows modular, deterministic, and scoped to relevant paths/events (`pull_request`, `push`, `workflow_dispatch`).
- Pin third-party actions to immutable commit SHAs (or well-defined version tags where appropriate) and restrict `permissions` to the minimum required.
- Cache dependencies cleanly (`actions/cache` or ecosystem setup actions) and fail fast on linting, typechecking, build, and test steps.
