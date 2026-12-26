import { useCallback, useEffect, useRef, useState } from "react";
import * as realUpdater from "./updater";
import type { AvailableUpdate } from "./updater";
import { readUpdatePrefs } from "./updatePrefs";

export type UpdateState =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "upToDate" }
  | { kind: "available"; version: string; notes: string | null }
  | { kind: "downloading"; percent: number | null }
  | { kind: "installing" }
  | { kind: "error"; during: "check" | "install"; detail: string };

export interface UpdaterApi {
  checkForUpdate(): Promise<AvailableUpdate | null>;
  restartApp(): Promise<void>;
}

export interface Updates {
  state: UpdateState;
  /** Set only by a silent (startup) check that found an update. */
  startupFound: boolean;
  check(opts?: { silent?: boolean }): Promise<void>;
  install(): Promise<void>;
}

/** Milliseconds after mount before the startup check. */
export const STARTUP_DELAY_MS = 5000;

/**
 * The startup delay. The web test harness may set `window.__SHIR_STARTUP_DELAY_MS__` to
 * shorten it. This changes timing only: it never lengthens the delay and never touches
 * what is checked or installed.
 */
export function startupDelayMs(): number {
  const override = (window as { __SHIR_STARTUP_DELAY_MS__?: unknown })
    .__SHIR_STARTUP_DELAY_MS__;
  return typeof override === "number" && override >= 0
    ? Math.min(override, STARTUP_DELAY_MS)
    : STARTUP_DELAY_MS;
}

let startupDone = false;
/** Test hook: lets the once-per-app-run startup check run again. */
export function resetStartupCheck(): void {
  startupDone = false;
}

const detailOf = (e: unknown): string =>
  e instanceof Error ? e.message : String(e);

export function useUpdates(updater: UpdaterApi = realUpdater): Updates {
  const [state, setState] = useState<UpdateState>({ kind: "idle" });
  const [startupFound, setStartupFound] = useState(false);
  const running = useRef(false);
  const pending = useRef<AvailableUpdate | null>(null);
  const api = useRef(updater);
  api.current = updater;

  const check = useCallback(
    async (opts?: { silent?: boolean }): Promise<void> => {
      const silent = opts?.silent === true;
      if (running.current) return;
      running.current = true;
      if (!silent) setState({ kind: "checking" });
      try {
        const update = await api.current.checkForUpdate();
        if (update === null) {
          pending.current = null;
          setState(silent ? { kind: "idle" } : { kind: "upToDate" });
        } else {
          pending.current = update;
          setState({
            kind: "available",
            version: update.version,
            notes: update.notes,
          });
          if (silent) setStartupFound(true);
        }
      } catch (e) {
        if (silent) {
          setState({ kind: "idle" });
          console.error("Update check failed", e);
        } else {
          setState({ kind: "error", during: "check", detail: detailOf(e) });
        }
      } finally {
        running.current = false;
      }
    },
    [],
  );

  const install = useCallback(async (): Promise<void> => {
    const update = pending.current;
    if (update === null || running.current) return;
    running.current = true;
    setState({ kind: "downloading", percent: null });
    try {
      await update.install(({ downloaded, total }) => {
        setState({
          kind: "downloading",
          percent:
            total !== null && total > 0
              ? Math.min(100, Math.floor((downloaded / total) * 100))
              : null,
        });
      });
      setState({ kind: "installing" });
      await api.current.restartApp();
    } catch (e) {
      setState({ kind: "error", during: "install", detail: detailOf(e) });
    } finally {
      running.current = false;
    }
  }, []);

  useEffect(() => {
    if (startupDone) return;
    const timer = window.setTimeout(() => {
      if (startupDone) return;
      startupDone = true;
      if (!readUpdatePrefs().autoCheck) return;
      if (navigator.webdriver === true) return;
      void check({ silent: true });
    }, startupDelayMs());
    return () => window.clearTimeout(timer);
  }, [check]);

  return { state, startupFound, check, install };
}
