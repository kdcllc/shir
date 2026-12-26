import { useId } from "react";
import { useT } from "../i18n";
import type { Updates } from "../useUpdates";
import styles from "./SettingsView.module.css";

export interface OllamaModel {
  name: string;
  sizeBytes: number | null;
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

/** The Settings page. */
export function SettingsView({
  onOpenAbout,
  diagramsDefault,
  onDiagramsDefaultChange,
}: SettingsViewProps) {
  const t = useT();
  const id = useId();
  return (
    <div className={styles.view} data-testid="settings-view">
      <h1>{t("settingsTitle")}</h1>
      <section
        id="settings-general"
        data-testid="settings-general"
        aria-labelledby={`${id}general`}
      >
        <h2 id={`${id}general`}>{t("settingsGeneral")}</h2>
      </section>
      <section
        id="settings-display"
        data-testid="settings-display"
        aria-labelledby={`${id}display`}
      >
        <h2 id={`${id}display`}>{t("settingsDisplay")}</h2>
        <label>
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
        aria-labelledby={`${id}ai`}
      >
        <h2 id={`${id}ai`}>{t("settingsAi")}</h2>
      </section>
      <section
        id="settings-updates"
        data-testid="settings-updates"
        aria-labelledby={`${id}updates`}
      >
        <h2 id={`${id}updates`}>{t("settingsUpdates")}</h2>
      </section>
      <section
        id="settings-about"
        data-testid="settings-about"
        aria-labelledby={`${id}about`}
      >
        <h2 id={`${id}about`}>{t("settingsAbout")}</h2>
        <button type="button" onClick={onOpenAbout}>
          {t("settingsOpenAbout")}
        </button>
      </section>
    </div>
  );
}
