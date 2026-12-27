# ADR 0001: Architecture style

- Status: accepted
- Date: 2026-12-27
- Hosting: on-prem (desktop app installed on the user's machine; the site is static)

## Context

Shir is a single-user, offline-first Tauri desktop app with a small static site, maintained by a
very small team. Nothing needs independent scaling or deployment. The risks worth guarding are
parsing and bidi correctness, the SQLite schema, and the IPC boundary.

## Decision

A modular monolith: a pnpm workspace of packages and apps plus one Rust crate. Services were
rejected (one process on one machine); revisit only if a server-side component appears.

## Bounded contexts

| Context        | Responsibility                                                     | Public API (the only thing others may use)           |
| -------------- | ------------------------------------------------------------------ | ---------------------------------------------------- |
| chord-core     | ChordPro parse/serialize, transpose, capo, import, bidi line model | `packages/chord-core/src/index.ts`                   |
| chord-render   | The only chord-sheet renderer                                      | `packages/chord-render/src/index.ts` and `fonts.css` |
| test-fixtures  | The only fixture corpus                                            | `packages/test-fixtures/src/index.ts`                |
| desktop web UI | Library, editor, setlists, export                                  | none (application)                                   |
| site           | Public web site and demo                                           | none (application)                                   |
| e2e            | WebdriverIO specs against the built app                            | none (tests)                                         |
| Rust crate     | Storage, IPC commands, file and Ollama access                      | tauri-specta generated bindings                      |

## Allowed dependencies

- `apps/*` -> `packages/*`
- `chord-render` -> `chord-core`
- Rust `commands` -> `db`, never the reverse

`chord-core` imports neither `chord-render` nor an app, `chord-render` imports no app, and no
package imports `e2e`. Everything not listed is forbidden.

## Critical surfaces

- `packages/chord-core/src`: the importer and the bidi line model
- `apps/desktop/src-tauri/src/db`: schema migrations
- `apps/desktop/src-tauri/src/commands`: the IPC surface

## Fitness functions

| Rule                                          | Tool                             | Config path                                                 |
| --------------------------------------------- | -------------------------------- | ----------------------------------------------------------- |
| Package import direction and no cycles        | dependency-cruiser               | `.dependency-cruiser.cjs`                                   |
| Layer dirs exist; tests match the patterns    | software-design layout check     | `design/layout.txt`                                         |
| No unused files, exports or types             | knip                             | `knip.json`                                                 |
| Rust `db` never imports `commands` or `tauri` | Vitest fitness test              | `scripts/rust-architecture.test.ts`                         |
| Rust format, lints and unused dependencies    | cargo fmt, clippy, cargo-machete | `scripts/rust-gate.sh`, `apps/desktop/src-tauri/Cargo.toml` |

From `design/layout.txt`, the layout check enforces only that declared layer dirs exist
(`layout/missing-layer`) and that test files match the declared patterns
(`layout/test-location`). Layers sit under both `packages/` and `apps/`, so the source root is the
repository root and `layout/misplaced` inspects no file. There is no `naming` directive.

software-design does not support Rust, so Rust is gated only by `scripts/rust-gate.sh` and
`scripts/rust-architecture.test.ts`.

## Consequences

Boundary violations fail on stop, on push and in CI. Known limits:

- The gate's `tsc` covers only the root tsconfig; per-package type checking stays in
  `pnpm typecheck`.
- Rerun the skill's `install.sh` only with `--dry-run`: a real run would recreate `biome.json`,
  and Biome would take over the gate from ESLint and Prettier.
- The gate needs Node 24 (`.nvmrc`). A hook run under Node 22 prints a
  `software-design: skipped` notice, which is not a pass.
