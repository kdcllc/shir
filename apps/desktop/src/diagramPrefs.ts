/** Persistence of the chord-diagram strip's shown/hidden state (same style as `i18n/locale.ts`). */
export const DIAGRAM_PREFS_KEY = "shir.diagrams";

export interface DiagramPrefs {
  strip: "shown" | "hidden";
}

const DEFAULTS: DiagramPrefs = { strip: "shown" };

/** Stored prefs, or the default (strip shown) when missing, malformed or storage throws. */
export function readDiagramPrefs(
  storage: Pick<Storage, "getItem"> | undefined = typeof window === "undefined"
    ? undefined
    : window.localStorage,
): DiagramPrefs {
  try {
    const raw = storage?.getItem(DIAGRAM_PREFS_KEY);
    if (raw === null || raw === undefined) return { ...DEFAULTS };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null) {
      const strip = (parsed as { strip?: unknown }).strip;
      if (strip === "shown" || strip === "hidden") return { strip };
    }
  } catch {
    // Unreadable storage or malformed JSON: fall through to the default.
  }
  return { ...DEFAULTS };
}

export function storeDiagramPrefs(
  storage: Pick<Storage, "setItem"> | undefined,
  prefs: DiagramPrefs,
): void {
  try {
    storage?.setItem(DIAGRAM_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Storage may be unavailable or full; the choice just is not remembered.
  }
}
