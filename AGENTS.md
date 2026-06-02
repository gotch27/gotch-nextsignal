# NextSignal Package Agent Guide

## Documentation

`docs/` contains user-facing documentation for how NextSignal works and how developers should build apps with it.

Keep package-facing documentation in these buckets:

- `docs/concepts/` for framework concepts and mental models.
- `docs/runtime/` for Next.js, auth, validation, workers, and scheduler behavior.
- `docs/infrastructure/` for adapters and durability boundaries.
- `docs/guides/` for task-oriented app development docs such as scaffold, conventions, and agent workflows.

Do not put planning notes, historical mapping, release checklists, or documentation-policy notes in `docs/`.

## Package Boundary

The npm tarball should include runtime code, generated type declarations, CLI files, templates, `README.md`, `LICENSE`, and `package.json`. Long-form docs should remain in the repository and stay excluded from the `files` list.

## Generated Apps

The scaffolded app template includes its own `AGENTS.md`. Keep it compact and app-oriented: process folders, route conventions, services, adapters, and result handling. Do not copy the full framework docs into generated apps.
