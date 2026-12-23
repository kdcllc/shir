/** Persistence of the startup update check (same style as `i18n/locale.ts`). */
export const UPDATE_PREFS_KEY = "shir.updates";

export interface UpdatePrefs {
  autoCheck: boolean;
}

/** Stored prefs, or the default (check on) when missing, malformed or storage throws. */
export function readUpdatePrefs(
  storage: Pick<Storage, "getItem"> | undefined = typeof window === "undefined"
    ? undefined
    : window.localStorage,
): UpdatePrefs {
  try {
    const raw = storage?.getItem(UPDATE_PREFS_KEY);
    if (raw !== null && raw !== undefined) {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed === "object" && parsed !== null) {
        const autoCheck = (parsed as { autoCheck?: unknown }).autoCheck;
        if (typeof autoCheck === "boolean") return { autoCheck };
      }
    }
  } catch {
    // Unreadable storage or malformed JSON: fall through to the default.
  }
  return { autoCheck: true };
}

export function storeUpdatePrefs(
  storage: Pick<Storage, "setItem"> | undefined,
  prefs: UpdatePrefs,
): void {
  try {
    storage?.setItem(UPDATE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Storage may be unavailable or full; the choice just is not remembered.
  }
}
