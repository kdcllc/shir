# Shir real-app E2E

WebdriverIO drives the real, built Shir debug binary through `tauri-driver` and
`WebKitWebDriver` (Linux). Every spec file starts the app against a fresh temporary
profile, so the suite never reads or writes the user's real data.

## Prerequisites

- A debug build: `pnpm tauri build --debug --no-bundle`
  (binary `apps/desktop/src-tauri/target/debug/shir`; override with `SHIR_E2E_APP`).
- `WebKitWebDriver`: `sudo apt install webkit2gtk-driver`
- `tauri-driver`, pinned to the latest non-prerelease release:
  `cargo install tauri-driver --locked --version 2.1.0`
  (found in `$CARGO_HOME/bin`, default `~/.cargo/bin`, or on `PATH`).
- A display: run under `xvfb-run -a`.
- The `he_IL.UTF-8` locale, which the locale spec needs:
  `sudo apt install locales && sudo locale-gen he_IL.UTF-8 en_US.UTF-8`
  (check with `locale -a | grep -i he_IL`). Without it WebKitGTK reports en-US and
  "starts in Hebrew on a fresh profile" fails. A VS Code snap terminal can hide this, as the snap sets `LOCPATH`.

Real-app runs must be headless: always start the suite, or any launch of the app binary,
under `xvfb-run -a`.

A missing `tauri-driver` or `WebKitWebDriver` stops the run at once with one line naming
the tool and its install command.

## Run

```sh
pnpm tauri build --debug --no-bundle
xvfb-run -a pnpm test:e2e
```

`pnpm --filter e2e test` is different: it runs only the driver-free unit tests of the
harness helpers (`src/*.test.ts`, vitest) and never starts WebdriverIO, tauri-driver or the
app. Root `pnpm test` runs it. The WebdriverIO specs are `specs/*.e2e.ts`.

There are no automatic retries (`specFileRetries` is not set), so a flake fails the run.
On 2026-12-26 three consecutive `xvfb-run -a pnpm test:e2e` runs passed: 9 of 9 spec files
and 38 of 38 tests in each.

## How a launch gets its environment

tauri-driver and WebKitWebDriver capabilities cannot set the app's environment. The
capability `tauri:options.application` therefore points at a generated wrapper script
(`<run dir>/launch.sh`) that exports `XDG_DATA_HOME`, `XDG_CONFIG_HOME`, `XDG_CACHE_HOME`,
`LANG`, `LC_ALL` and `LANGUAGE` and then `exec`s the real binary. It also exports
`SHIR_NO_UPDATE_CHECK=1`, which turns off the app's startup update check so a spec never
reaches the network for an update.

- `beforeSession` (`wdio.conf.ts`) creates a new temporary profile directory and writes
  the wrapper for English (`en_US.UTF-8`) before each spec file's session starts.
- `relaunch({ lang, fresh })` (`src/harness.ts`) rewrites the wrapper and calls
  `browser.reloadSession()`, which closes the app and starts a new one. Without `fresh` it
  reuses the same directories, which is how persistence across a restart is tested; with
  `fresh` it deletes them first.
- `afterSession` removes the spec file's profile; `onComplete` removes the run directory
  and stops tauri-driver. `onPrepare` starts tauri-driver on port 4444 (log in `logs/`).

Specs assert against the `EN` and `HE` resources of `apps/desktop/src/i18n`, not
hard-coded copies.

## Specs

`waitForShell` marks the first-run tour done (`shir.help` in `localStorage`) and reloads on
a fresh profile, so the tour never covers a spec.

| Spec               | Covers                                                                                                                                                                                 |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `locale.e2e.ts`    | first-launch detection, toggle, persistence, mirroring                                                                                                                                 |
| `direction.e2e.ts` | song direction and the `+` transpose glyph inside the Hebrew UI                                                                                                                        |
| `library.e2e.ts`   | language filter, artist sort, persistence across a restart                                                                                                                             |
| `editor.e2e.ts`    | g7 F19 (real double-click) and F54 (picker vs Add section)                                                                                                                             |
| `setlists.e2e.ts`  | setlist core flow: create, add two songs, reorder, transpose/capo, persistence after a restart, duplicate, song-delete cascade, delete duplicate                                       |
| `print.e2e.ts`     | g7 F28: print rules unwrapped in the real WebKitGTK cascade; chrome hidden, lyrics visible (English and Hebrew UI)                                                                     |
| `diagrams.e2e.ts`  | chord diagram strip: one diagram per distinct chord, transpose changes the caption, popover on a chord reached with Tab, hide and restore across a restart, RTL strip with LTR figures |
| `about.e2e.ts`     | About dialog: no update banner after launch, app version, automatic check on by default and off after a restart, Escape closes, Hebrew title                                           |
| `ai-import.e2e.ts` | Import with AI paste-back: attach prompt, copy result, a two-song reply reviewed and saved, Hebrew chord rendered as an LTR symbol                                                     |
| `shell.e2e.ts`     | navigation rail and `aria-current`, Help view, Ollama rejected address and closed localhost port (no real Ollama), theme and Ollama URL persistence across a restart                   |

## Update banner coverage

No real-app spec shows the update banner. The startup check is disabled for e2e
(`SHIR_NO_UPDATE_CHECK=1` leaves the updater plugin unregistered), and showing the banner
here would need a production hook or a network call. `about.e2e.ts` asserts that no banner
appears. The banner and its hiding in print are covered on the built frontend, in Chromium
and WebKit, by `apps/desktop/web/g13.web.ts`.

## F39 (Paste from the real clipboard): not added

Per Q&A 20 the Paste spec is only added if WebKitGTK lets the page read the clipboard.
It does not. With text placed on the clipboard from outside the page
(`xclip -selection clipboard -i`, confirmed with `xclip -o`), under xvfb with
WebKitWebDriver 2.50.4, both a direct `navigator.clipboard.readText()` call and one made
from a real WebDriver click on the Paste button reject with:

```
NotAllowedError: The request is not allowed by the user agent or the platform in the
current context, possibly because the user denied permission.
```

(`navigator.clipboard.readText` exists and `window.isSecureContext` is true.) The editor
then shows its own fallback, "Could not read the clipboard. Paste with Ctrl+V, then use
Convert." (`editor-paste-error`). The clipboard is never faked inside the page, so no
F39 spec exists. This was re-checked in g12 and stays a recorded limitation (wontfix, D4).

## Node version

`webdriverio` and the `@wdio/*` packages are pinned at 10.1.0, not 10.2.0: 10.2.0 requires
Node >=24.22.1 and the repo enforces `engine-strict` with Node 24. `expect-webdriverio` is
pinned to 8.0.0 for the same reason (8.1.0 needs Node >=24.22.1). Raise all of them
together when the repo's Node floor moves.
