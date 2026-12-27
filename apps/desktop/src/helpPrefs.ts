/** Persistence of the first-run tour state (same style as `updatePrefs.ts`). */
export const HELP_PREFS_KEY = "shir.help";

declare global {
  interface Window {
    /** Set by tests to keep the first-run tour closed. */
    __SHIR_NO_TOUR__?: boolean;
  }
}

export interface HelpPrefs {
  tourDone: boolean;
}

/** Stored prefs, or the default (tour not done) when missing or invalid. */
export function readHelpPrefs(
  storage: Pick<Storage, "getItem"> | undefined = typeof window === "undefined"
    ? undefined
    : window.localStorage,
): HelpPrefs {
  try {
    const parsed: unknown = JSON.parse(
      storage?.getItem(HELP_PREFS_KEY) ?? "null",
    );
    if (typeof parsed === "object" && parsed !== null) {
      const { tourDone } = parsed as { tourDone?: unknown };
      if (typeof tourDone === "boolean") return { tourDone };
    }
  } catch {
    // Unreadable storage or malformed JSON: fall through to the default.
  }
  return { tourDone: false };
}

export function storeHelpPrefs(
  storage: Pick<Storage, "setItem"> | undefined,
  prefs: HelpPrefs,
): void {
  try {
    storage?.setItem(HELP_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Storage may be unavailable or full; the choice just is not remembered.
  }
}

/** True under tests and browser automation, where the tour must not open by itself. */
export function tourSuppressed(
  win: {
    __SHIR_NO_TOUR__?: unknown;
    navigator?: { webdriver?: boolean };
  } = window,
): boolean {
  return win.__SHIR_NO_TOUR__ === true || win.navigator?.webdriver === true;
}
