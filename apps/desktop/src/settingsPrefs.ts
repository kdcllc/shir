/** Persistence of the appearance settings (same style as `updatePrefs.ts`). */
export const SETTINGS_PREFS_KEY = "shir.settings";

export const THEMES = ["system", "light", "dark"] as const;
export const FONT_SCALES = [90, 100, 115, 130] as const;

export interface SettingsPrefs {
  theme: (typeof THEMES)[number];
  fontScale: (typeof FONT_SCALES)[number];
}

/** Stored prefs; each missing or invalid field falls back to its default. */
export function readSettingsPrefs(
  storage: Pick<Storage, "getItem"> | undefined = typeof window === "undefined"
    ? undefined
    : window.localStorage,
): SettingsPrefs {
  let stored: { theme?: unknown; fontScale?: unknown } = {};
  try {
    const parsed: unknown = JSON.parse(
      storage?.getItem(SETTINGS_PREFS_KEY) ?? "null",
    );
    if (typeof parsed === "object" && parsed !== null) stored = parsed;
  } catch {
    // Unreadable storage or malformed JSON: fall through to the defaults.
  }
  return {
    theme: THEMES.find((v) => v === stored.theme) ?? "system",
    fontScale: FONT_SCALES.find((v) => v === stored.fontScale) ?? 100,
  };
}

export function storeSettingsPrefs(
  storage: Pick<Storage, "setItem"> | undefined,
  prefs: SettingsPrefs,
): void {
  try {
    storage?.setItem(SETTINGS_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Storage may be unavailable or full; the choice just is not remembered.
  }
}
