import { useId, useState } from "react";
import { useT } from "../i18n";
import styles from "./GuidedTour.module.css";

export interface GuidedTourProps {
  open: boolean;
  /** `done` is true when the last step was finished, false when skipped. */
  onClose(done: boolean): void;
}

const STEPS = [
  { title: "tourNavTitle", body: "tourNavBody" },
  { title: "tourSearchTitle", body: "tourSearchBody" },
  { title: "tourFiltersTitle", body: "tourFiltersBody" },
  { title: "tourPaneTitle", body: "tourPaneBody" },
  { title: "tourSettingsTitle", body: "tourSettingsBody" },
] as const;

/** The first-run coach marks; closing unmounts them, so a replay starts at step one. */
export function GuidedTour({ open, onClose }: GuidedTourProps) {
  return open ? <TourSteps onClose={onClose} /> : null;
}

function TourSteps({ onClose }: Pick<GuidedTourProps, "onClose">) {
  const t = useT();
  const titleId = useId();
  const [index, setIndex] = useState(0);

  const step = STEPS[index]!;
  const last = index === STEPS.length - 1;
  return (
    <div
      className={styles.tour}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      data-testid="tour"
      data-ui-chrome
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose(false);
      }}
    >
      <p>{t("tourStep", { n: index + 1, total: STEPS.length })}</p>
      <h2 id={titleId}>{t(step.title)}</h2>
      <p>{t(step.body)}</p>
      <div className={styles.actions}>
        <button
          type="button"
          data-testid="tour-back"
          disabled={index === 0}
          onClick={() => setIndex(index - 1)}
        >
          {t("tourBack")}
        </button>
        <button
          type="button"
          data-testid="tour-skip"
          onClick={() => onClose(false)}
        >
          {t("tourSkip")}
        </button>
        <button
          type="button"
          data-testid="tour-next"
          onClick={() => (last ? onClose(true) : setIndex(index + 1))}
        >
          {t(last ? "tourDone" : "tourNext")}
        </button>
      </div>
    </div>
  );
}
