import type { Lang } from "../screenshots";
import { en, type Dict, type StringKey } from "./en";
import { he } from "./he";

export type { Dict, StringKey };
export const DICTS: Record<Lang, Dict> = { en, he };

/** Look up a string and fill `{name}` placeholders. */
export function t(
  lang: Lang,
  key: StringKey,
  vars?: Record<string, string | number>,
): string {
  const raw = DICTS[lang][key];
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (m, k: string) =>
    k in vars ? String(vars[k]) : m,
  );
}
