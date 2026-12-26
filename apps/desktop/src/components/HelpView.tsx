import { useT } from "../i18n";
import styles from "./HelpView.module.css";

export interface HelpViewProps {
  onStartTour(): void;
  initialTopic?: string;
}

/** The Help page. */
export function HelpView({ onStartTour }: HelpViewProps) {
  const t = useT();
  return (
    <div className={styles.view} data-testid="help-view">
      <h1>{t("helpTitle")}</h1>
      <input
        type="search"
        data-testid="help-search"
        aria-label={t("helpSearchLabel")}
        placeholder={t("helpSearchPlaceholder")}
      />
      <ul aria-label={t("helpTopics")}>
        <li>
          <button type="button" data-testid="help-topic">
            {t("helpTopics")}
          </button>
        </li>
      </ul>
      <article data-testid="help-article">
        <h2>{t("helpTopics")}</h2>
      </article>
      <button type="button" data-testid="help-start-tour" onClick={onStartTour}>
        {t("helpStartTour")}
      </button>
    </div>
  );
}
