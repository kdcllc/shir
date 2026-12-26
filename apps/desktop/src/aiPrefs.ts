/** Persistence of the local-model (Ollama) settings (same style as `updatePrefs.ts`). */
export const AI_PREFS_KEY = "shir.ai";

export const AI_TIMEOUT_MIN_SECS = 10;
export const AI_TIMEOUT_MAX_SECS = 600;

export interface AiPrefs {
  baseUrl: string;
  model: string | null;
  timeoutSecs: number;
}

const DEFAULTS: Readonly<AiPrefs> = {
  baseUrl: "http://localhost:11434",
  model: null,
  timeoutSecs: 120,
};

/** Stored prefs; each missing or invalid field falls back to its default. */
export function readAiPrefs(
  storage: Pick<Storage, "getItem"> | undefined = typeof window === "undefined"
    ? undefined
    : window.localStorage,
): AiPrefs {
  let stored: { baseUrl?: unknown; model?: unknown; timeoutSecs?: unknown } =
    {};
  try {
    const parsed: unknown = JSON.parse(
      storage?.getItem(AI_PREFS_KEY) ?? "null",
    );
    if (typeof parsed === "object" && parsed !== null) stored = parsed;
  } catch {
    // Unreadable storage or malformed JSON: fall through to the defaults.
  }
  const { baseUrl, model, timeoutSecs } = stored;
  return {
    baseUrl:
      typeof baseUrl === "string" && baseUrl.trim() !== ""
        ? baseUrl
        : DEFAULTS.baseUrl,
    model: typeof model === "string" && model !== "" ? model : DEFAULTS.model,
    timeoutSecs:
      typeof timeoutSecs === "number" && Number.isFinite(timeoutSecs)
        ? Math.min(
            AI_TIMEOUT_MAX_SECS,
            Math.max(AI_TIMEOUT_MIN_SECS, Math.round(timeoutSecs)),
          )
        : DEFAULTS.timeoutSecs,
  };
}

export function storeAiPrefs(
  storage: Pick<Storage, "setItem"> | undefined,
  prefs: AiPrefs,
): void {
  try {
    storage?.setItem(AI_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Storage may be unavailable or full; the choice just is not remembered.
  }
}
