import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useT } from "../i18n";
import {
  AI_TIMEOUT_MAX_SECS,
  AI_TIMEOUT_MIN_SECS,
  readAiPrefs,
  storeAiPrefs,
  type AiPrefs,
} from "../aiPrefs";
import { HintButton } from "./HintButton";
import type { OllamaClient } from "./SettingsView";
import styles from "./OllamaSettings.module.css";

export interface OllamaSettingsProps {
  client: OllamaClient;
}

/** Stored as keys so the text follows a language switch. */
type Status =
  | {
      key:
        | "settingsChecking"
        | "settingsNotRunning"
        | "settingsTimeout"
        | "settingsInvalidUrl"
        | "settingsNotOllama"
        | "settingsConnectionFailed";
    }
  | { key: "settingsConnected"; vars: { version: string } };

/**
 * A 404 from the version or tag list is `notOllama`: the address answers but is
 * not an Ollama server. `modelNotFound` is not expected here and reads as a
 * failed connection, never as a missing model.
 */
function failure(e: unknown): Status {
  switch ((e as { kind?: unknown } | null)?.kind) {
    case "unreachable":
      return { key: "settingsNotRunning" };
    case "timeout":
      return { key: "settingsTimeout" };
    case "invalidUrl":
      return { key: "settingsInvalidUrl" };
    case "notOllama":
      return { key: "settingsNotOllama" };
    default:
      return { key: "settingsConnectionFailed" };
  }
}

/** Local-model (Ollama) settings. */
export function OllamaSettings({ client }: OllamaSettingsProps) {
  const t = useT();
  const id = useId();
  const [prefs, setPrefs] = useState(() => readAiPrefs());
  const [url, setUrl] = useState(prefs.baseUrl);
  const [timeout, setTimeoutText] = useState(String(prefs.timeoutSecs));
  const [models, setModels] = useState<string[] | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  // Only the latest request may update the screen.
  const latest = useRef(0);

  const save = (patch: Partial<AiPrefs>) => {
    const next = { ...readAiPrefs(), ...patch };
    storeAiPrefs(window.localStorage, next);
    setPrefs(next);
  };

  /** Saves the typed URL (blank means the default) and returns it. */
  const commitUrl = (): string => {
    const typed = url.trim();
    storeAiPrefs(window.localStorage, { ...readAiPrefs(), baseUrl: typed });
    const next = readAiPrefs();
    setUrl(next.baseUrl);
    if (next.baseUrl !== prefs.baseUrl) {
      latest.current++;
      setModels(null);
      setStatus(null);
    }
    setPrefs(next);
    return next.baseUrl;
  };

  const commitTimeout = () => {
    const value = timeout.trim() === "" ? NaN : Number(timeout);
    const timeoutSecs = Number.isFinite(value)
      ? Math.min(
          AI_TIMEOUT_MAX_SECS,
          Math.max(AI_TIMEOUT_MIN_SECS, Math.round(value)),
        )
      : prefs.timeoutSecs;
    setTimeoutText(String(timeoutSecs));
    save({ timeoutSecs });
  };

  /** A `silent` load reports no failure: the user has not asked for anything yet. */
  const loadModels = useCallback(
    async (
      baseUrl: string,
      request: number,
      silent = false,
    ): Promise<boolean> => {
      try {
        const list = (await client.listModels(baseUrl)) ?? [];
        if (request === latest.current) setModels(list.map((m) => m.name));
        return true;
      } catch (e) {
        if (request === latest.current) {
          setModels(null);
          if (!silent) setStatus(failure(e));
        }
        return false;
      }
    },
    [client],
  );

  useEffect(() => {
    void loadModels(readAiPrefs().baseUrl, ++latest.current, true);
  }, [loadModels]);

  const refresh = () => {
    const baseUrl = commitUrl();
    setStatus(null);
    void loadModels(baseUrl, ++latest.current);
  };

  const test = async () => {
    const baseUrl = commitUrl();
    const request = ++latest.current;
    setStatus({ key: "settingsChecking" });
    try {
      const { version } = await client.check(baseUrl);
      if (request !== latest.current) return;
      setStatus({ key: "settingsConnected", vars: { version } });
      await loadModels(baseUrl, request);
    } catch (e) {
      if (request === latest.current) setStatus(failure(e));
    }
  };

  const { model } = prefs;
  const listed = models ?? [];
  const missing = models !== null && model !== null && !models.includes(model);
  const options =
    model !== null && !listed.includes(model) ? [model, ...listed] : listed;

  return (
    <div className={styles.ollama}>
      <div className={styles.field}>
        <label htmlFor={`${id}url`}>{t("settingsOllamaUrl")}</label>
        <HintButton label={t("hintOllamaUrl")}>
          {t("settingsOllamaUrlHelp")}
        </HintButton>
        <input
          id={`${id}url`}
          className={styles.input}
          type="url"
          dir="ltr"
          spellCheck={false}
          autoComplete="off"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onBlur={commitUrl}
          onKeyDown={(e) => {
            if (e.key === "Enter") commitUrl();
          }}
        />
      </div>
      <button
        type="button"
        className={styles.button}
        onClick={() => void test()}
      >
        {t("settingsTestConnection")}
      </button>
      <div className={styles.field}>
        <label htmlFor={`${id}model`}>{t("settingsModel")}</label>
        <select
          id={`${id}model`}
          className={styles.input}
          value={model ?? ""}
          onChange={(e) => save({ model: e.target.value || null })}
        >
          <option value="">{t("settingsModelNone")}</option>
          {options.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <button type="button" className={styles.button} onClick={refresh}>
          {t("settingsRefreshModels")}
        </button>
      </div>
      <div className={styles.field}>
        <label htmlFor={`${id}timeout`}>{t("settingsRequestTimeout")}</label>
        <input
          id={`${id}timeout`}
          className={styles.input}
          type="number"
          inputMode="numeric"
          min={AI_TIMEOUT_MIN_SECS}
          max={AI_TIMEOUT_MAX_SECS}
          value={timeout}
          onChange={(e) => setTimeoutText(e.target.value)}
          onBlur={commitTimeout}
          onKeyDown={(e) => {
            if (e.key === "Enter") commitTimeout();
          }}
        />
      </div>
      <div className={styles.status} role="status" aria-live="polite">
        {status && (
          <p>{"vars" in status ? t(status.key, status.vars) : t(status.key)}</p>
        )}
        {models?.length === 0 && <p>{t("settingsNoModels")}</p>}
        {missing && <p>{t("settingsModelMissing", { model })}</p>}
      </div>
    </div>
  );
}
