// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { applyAppearance, resolvedTheme } from "./appearance";
import { FONT_SCALES, THEMES } from "./settingsPrefs";

describe("applyAppearance", () => {
  it.each(THEMES)("sets data-theme=%s on <html>", (theme) => {
    applyAppearance(document, { theme, fontScale: 100 });
    expect(document.documentElement.getAttribute("data-theme")).toBe(theme);
  });

  it.each(FONT_SCALES)("sets --app-font-scale for %i%%", (fontScale) => {
    applyAppearance(document, { theme: "system", fontScale });
    expect(
      document.documentElement.style.getPropertyValue("--app-font-scale"),
    ).toBe(String(fontScale / 100));
  });
});

describe("resolvedTheme", () => {
  it.each([true, false])("system follows matchMedia (dark=%s)", (matches) => {
    const matchMedia = vi.fn(() => ({ matches }));
    expect(resolvedTheme("system", matchMedia)).toBe(
      matches ? "dark" : "light",
    );
    expect(matchMedia).toHaveBeenCalledWith("(prefers-color-scheme: dark)");
  });

  it.each(["light", "dark"] as const)("forced %s ignores the OS", (pref) => {
    for (const matches of [true, false]) {
      expect(resolvedTheme(pref, () => ({ matches }))).toBe(pref);
    }
  });
});
