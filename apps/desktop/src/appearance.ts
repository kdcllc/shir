/** Applies the stored theme and font scale to `<html>` (styles/tokens.css reads them). */
import type { SettingsPrefs } from "./settingsPrefs";

export function applyAppearance(doc: Document, prefs: SettingsPrefs): void {
  const root = doc.documentElement;
  root.setAttribute("data-theme", prefs.theme);
  root.style.setProperty("--app-font-scale", String(prefs.fontScale / 100));
}

/** The palette a theme preference shows right now; `system` asks the OS. */
export function resolvedTheme(
  pref: SettingsPrefs["theme"],
  matchMedia: (query: string) => Pick<MediaQueryList, "matches">,
): "light" | "dark" {
  if (pref !== "system") return pref;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
