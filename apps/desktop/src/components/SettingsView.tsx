import { useEffect, useId, useState } from "react";
import { useLocale, useT } from "../i18n";
import { applyAppearance } from "../appearance";
import {
  FONT_SCALES,
  THEMES,
  readSettingsPrefs,
  storeSettingsPrefs,
  type SettingsPrefs,
} from "../settingsPrefs";
import { getAppVersion } from "../updater";
import { readUpdatePrefs, storeUpdatePrefs } from "../updatePrefs";
import type { Updates } from "../useUpdates";
import { OllamaSettings } from "./OllamaSettings";
import styles from "./SettingsView.module.css";

export interface OllamaModel {
  name: string;
  sizeBytes?: number | null;
}

export interface OllamaClient {
  listModels(baseUrl: string): Promise<OllamaModel[]>;
  check(baseUrl: string): Promise<{ version: string }>;
}

export interface SettingsViewProps {
  updates: Updates;
  onOpenAbout(): void;
  diagramsDefault: boolean;
  onDiagramsDefaultChange(v: boolean): void;
  ollama: OllamaClient;
}

const THEME_KEYS = {
  system: "settingsThemeSystem",
  light: "settingsThemeLight",
  dark: "settingsThemeDark",
} as const;

const FONT_KEYS = {
  90: "settingsFontSmall",
  100: "settingsFontDefault",
  115: "settingsFontLarge",
  130: "settingsFontLarger",
} as const;

const LANGUAGES = [
  { locale: "he", key: "localeHebrew" },
  { locale: "en", key: "localeEnglish" },
] as const;

const SECTIONS = [
  { id: "settings-general", key: "settingsGeneral" },
  { id: "settings-display", key: "settingsDisplay" },
  { id: "settings-ai", key: "settingsAi" },
  { id: "settings-updates", key: "settingsUpdates" },
  { id: "settings-about", key: "settingsAbout" },
] as const;

/** The Settings page. */
export function SettingsView({
  updates,
  onOpenAbout,
  diagramsDefault,
  onDiagramsDefaultChange,
  ollama,
}: SettingsViewProps) {
  const t = useT();
  const id = useId();
  const { locale, setLocale } = useLocale();
  const [prefs, setPrefs] = useState(() => readSettingsPrefs());
  const [autoCheck, setAutoCheck] = useState(() => readUpdatePrefs().autoCheck);
  const [version, setVersion] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    Promise.resolve()
      .then(getAppVersion)
      .then(
        (v) => live && setVersion(v),
        () => live && setVersion(null),
      );
    return () => {
      live = false;
    };
  }, []);

  const changePrefs = (patch: Partial<SettingsPrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    storeSettingsPrefs(window.localStorage, next);
    applyAppearance(document, next);
  };

  const { state } = updates;
  const busy =
    state.kind === "checking" ||
    state.kind === "downloading" ||
    state.kind === "installing";

  let status = "";
  switch (state.kind) {
    case "checking":
      status = t("updatesChecking");
      break;
    case "upToDate":
      status = t("updatesUpToDate");
      break;
    case "available":
      status = t("updatesAvailable", { version: state.version });
      break;
    case "downloading":
      status =
        state.percent === null
          ? t("updatesDownloadingUnknown")
          : t("updatesDownloading", { percent: state.percent });
      break;
    case "installing":
      status = t("updatesInstalling");
      break;
    case "error":
      status =
        state.during === "check"
          ? t("updatesCheckFailed")
          : t("updatesInstallFailed");
      break;
    case "idle":
      break;
  }

  return (
    <div className={styles.view} data-testid="settings-view" data-ui-chrome>
      <h1>{t("settingsTitle")}</h1>
      <div className={styles.layout}>
        <nav className={styles.nav} aria-label={t("settingsSections")}>
          <ul>
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`}>{t(s.key)}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div className={styles.sections}>
          <section
            id="settings-general"
            data-testid="settings-general"
            className={styles.section}
            aria-labelledby={`${id}general`}
          >
            <h2 id={`${id}general`}>{t("settingsGeneral")}</h2>
            <fieldset className={styles.group}>
              <legend>{t("settingsLanguage")}</legend>
              {LANGUAGES.map((l) => (
                <label key={l.locale} className={styles.choice}>
                  <input
                    type="radio"
                    name={`${id}language`}
                    checked={locale === l.locale}
                    onChange={() => setLocale(l.locale)}
                  />
                  <span lang={l.locale}>{t(l.key)}</span>
                </label>
              ))}
            </fieldset>
            <fieldset className={styles.group}>
              <legend>{t("settingsTheme")}</legend>
              {THEMES.map((theme) => (
                <label key={theme} className={styles.choice}>
                  <input
                    type="radio"
                    name={`${id}theme`}
                    checked={prefs.theme === theme}
                    onChange={() => changePrefs({ theme })}
                  />
                  {t(THEME_KEYS[theme])}
                </label>
              ))}
            </fieldset>
          </section>
          <section
            id="settings-display"
            data-testid="settings-display"
            className={styles.section}
            aria-labelledby={`${id}display`}
          >
            <h2 id={`${id}display`}>{t("settingsDisplay")}</h2>
            <fieldset className={styles.group}>
              <legend>{t("settingsFontSize")}</legend>
              {FONT_SCALES.map((fontScale) => (
                <label key={fontScale} className={styles.segment}>
                  <input
                    type="radio"
                    name={`${id}font`}
                    checked={prefs.fontScale === fontScale}
                    onChange={() => changePrefs({ fontScale })}
                  />
                  {t(FONT_KEYS[fontScale])}
                </label>
              ))}
            </fieldset>
            <label className={styles.choice}>
              <input
                type="checkbox"
                checked={diagramsDefault}
                onChange={(e) => onDiagramsDefaultChange(e.target.checked)}
              />
              {t("settingsDiagramsDefault")}
            </label>
          </section>
          <section
            id="settings-ai"
            data-testid="settings-ai"
            className={styles.section}
            aria-labelledby={`${id}ai`}
          >
            <h2 id={`${id}ai`}>{t("settingsAi")}</h2>
            <OllamaSettings client={ollama} />
          </section>
          <section
            id="settings-updates"
            data-testid="settings-updates"
            className={styles.section}
            aria-labelledby={`${id}updates`}
          >
            <h2 id={`${id}updates`}>{t("settingsUpdates")}</h2>
            <label className={styles.choice}>
              <input
                type="checkbox"
                checked={autoCheck}
                onChange={(e) => {
                  setAutoCheck(e.target.checked);
                  storeUpdatePrefs(window.localStorage, {
                    autoCheck: e.target.checked,
                  });
                }}
              />
              {t("updatesAutoCheck")}
            </label>
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.button}
                disabled={busy}
                onClick={() => void updates.check()}
              >
                {t("settingsCheckNow")}
              </button>
              {state.kind === "available" && (
                <button
                  type="button"
                  className={styles.button}
                  onClick={() => void updates.install()}
                >
                  {t("updatesInstall")}
                </button>
              )}
            </div>
            <p className={styles.status} role="status" aria-live="polite">
              {status}
            </p>
          </section>
          <section
            id="settings-about"
            data-testid="settings-about"
            className={styles.section}
            aria-labelledby={`${id}about`}
          >
            <h2 id={`${id}about`}>{t("settingsAbout")}</h2>
            <p>
              {t("appName")} {t("separator")}{" "}
              <bdi lang="he">{t("appNameHebrew")}</bdi>
            </p>
            <p className={styles.status}>
              {version === undefined
                ? ""
                : version === null
                  ? t("aboutVersionUnknown")
                  : t("aboutVersion", { version })}
            </p>
            <p>{t("settingsAiPrivacy")}</p>
            <button
              type="button"
              className={styles.button}
              onClick={onOpenAbout}
            >
              {t("settingsOpenAbout")}
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
