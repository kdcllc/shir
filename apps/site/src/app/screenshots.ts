export const SCREENSHOTS = [
  "library",
  "diagrams",
  "editor",
  "setlist",
  "about",
] as const;

export type ScreenshotName = (typeof SCREENSHOTS)[number];
export type Lang = "en" | "he";

/** Path relative to the Vite base, e.g. `screenshots/library-en.png`. */
export function screenshotPath(name: ScreenshotName, lang: Lang): string {
  return `screenshots/${name}-${lang}.png`;
}
