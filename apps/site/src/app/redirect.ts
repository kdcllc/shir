import type { Lang } from "./screenshots";

/** Pick the landing language from a `navigator.languages`-style list. */
export function pickLanguage(languages: readonly string[] | undefined): Lang {
  const first = languages?.[0];
  return typeof first === "string" && /^he(?:$|-)/i.test(first) ? "he" : "en";
}

/** Relative target of the root redirect. */
export function redirectTarget(languages: readonly string[] | undefined) {
  return `./${pickLanguage(languages)}/`;
}
