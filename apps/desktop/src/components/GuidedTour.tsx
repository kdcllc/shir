import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { useT } from "../i18n";
import styles from "./GuidedTour.module.css";

export interface GuidedTourProps {
  open: boolean;
  /** `done` is true when the last step was finished, false when skipped. */
  onClose(done: boolean): void;
}

const STEPS = [
  {
    title: "tourNavTitle",
    body: "tourNavBody",
    target: '[data-testid="nav-rail"]',
  },
  {
    title: "tourSearchTitle",
    body: "tourSearchBody",
    target: '[data-testid="search-input"]',
  },
  {
    title: "tourFiltersTitle",
    body: "tourFiltersBody",
    target: '[data-testid="library-filter-all"]',
  },
  {
    title: "tourPaneTitle",
    body: "tourPaneBody",
    target: '[data-testid="song-pane"]',
  },
  {
    title: "tourSettingsTitle",
    body: "tourSettingsBody",
    target: '[data-testid="nav-settings"]',
  },
] as const;

const GAP = 12;
const EDGE = 8;

interface Placement {
  spot: CSSProperties;
  card: CSSProperties;
}

const clamp = (value: number, max: number) =>
  Math.max(EDGE, Math.min(value, max));

/**
 * Positions in logical coordinates (`start` is measured from the inline-start
 * edge of the window), so right-to-left mirrors. `null` means no target.
 */
function place(selector: string, card: HTMLElement | null): Placement | null {
  const element = document.querySelector(selector);
  if (!element) return null;
  // A filter button stands for its whole radio group.
  const rect = (
    element.closest('[role="radiogroup"]') ?? element
  ).getBoundingClientRect();
  const { innerWidth: width, innerHeight: height } = window;
  const rtl = document.documentElement.dir === "rtl";
  const start = rtl ? width - rect.right : rect.left;
  const cardWidth = card?.offsetWidth || 320;
  const cardHeight = card?.offsetHeight || 220;
  let top = rect.bottom + GAP;
  let cardStart = start;
  if (top + cardHeight > height - EDGE) {
    if (rect.top - GAP - cardHeight >= EDGE) {
      top = rect.top - GAP - cardHeight;
    } else {
      // Tall target: sit beside it.
      top = rect.top;
      cardStart = start + rect.width + GAP;
    }
  }
  return {
    spot: {
      "--tour-top": `${rect.top}px`,
      "--tour-start": `${start}px`,
      "--tour-width": `${rect.width}px`,
      "--tour-height": `${rect.height}px`,
    } as CSSProperties,
    card: {
      "--tour-top": `${clamp(top, height - cardHeight - EDGE)}px`,
      "--tour-start": `${clamp(cardStart, width - cardWidth - EDGE)}px`,
    } as CSSProperties,
  };
}

/** The first-run coach marks; closing unmounts them, so a replay starts at step one. */
export function GuidedTour({ open, onClose }: GuidedTourProps) {
  return open ? <TourSteps onClose={onClose} /> : null;
}

function TourSteps({ onClose }: Pick<GuidedTourProps, "onClose">) {
  const t = useT();
  const titleId = useId();
  const bodyId = useId();
  const [index, setIndex] = useState(0);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const card = useRef<HTMLDivElement>(null);

  const step = STEPS[index]!;
  const last = index === STEPS.length - 1;

  // Declared before the focus effect, so it sees the element focused earlier.
  useEffect(() => {
    const trigger = document.activeElement;
    return () => {
      if (trigger instanceof HTMLElement) trigger.focus();
    };
  }, []);

  useEffect(() => {
    card.current?.focus();
  }, [index]);

  useLayoutEffect(() => {
    const update = () => setPlacement(place(step.target, card.current));
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [step.target, t]);

  // Escape also skips when focus fell back to the page itself.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const inTour = card.current?.contains(e.target as Node);
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (!inTour && e.target !== document.body) return;
      e.preventDefault();
      onClose(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div data-ui-chrome>
      {placement && (
        <div
          className={styles.spotlight}
          style={placement.spot}
          aria-hidden="true"
        />
      )}
      <div
        ref={card}
        className={`${styles.tour} ${placement ? styles.anchored : styles.centred}`}
        style={placement?.card}
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        tabIndex={-1}
        data-testid="tour"
        data-placement={placement ? "target" : "centre"}
      >
        <p>{t("tourStep", { n: index + 1, total: STEPS.length })}</p>
        <h2 id={titleId}>{t(step.title)}</h2>
        <p id={bodyId}>{t(step.body)}</p>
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
    </div>
  );
}
