import type { ChordDiagramData } from "chord-core";
import { useState } from "react";
import { ChordDiagram } from "./ChordDiagram";
import styles from "./DiagramStrip.module.css";

export interface DiagramStripLabels {
  region: string;
  noDiagram: string;
  previousVoicing: string;
  nextVoicing: string;
  voicingOf: (n: number, total: number) => string;
}

export interface DiagramStripProps {
  entries: readonly { chord: string; diagram: ChordDiagramData | null }[];
  labels: DiagramStripLabels;
  variant?: "screen" | "print";
  /** Controlled voicing index per chord; omit for internal state. */
  voicings?: Readonly<Record<string, number>>;
  onVoicingChange?: (chord: string, index: number) => void;
}

/** Diagrams for a song: screen (chrome, voicing controls) or print (plain cards). */
export function DiagramStrip({
  entries,
  labels,
  variant = "screen",
  voicings,
  onVoicingChange,
}: DiagramStripProps) {
  const [internal, setInternal] = useState<Record<string, number>>({});
  if (entries.length === 0) return null;
  const current = (chord: string) => (voicings ?? internal)[chord] ?? 0;
  const change = (chord: string, index: number) => {
    if (!voicings) setInternal((s) => ({ ...s, [chord]: index }));
    onVoicingChange?.(chord, index);
  };
  const print = variant === "print";

  return (
    <section
      data-diagram-strip={variant}
      data-ui-chrome={print ? undefined : ""}
      aria-label={print ? undefined : labels.region}
      className={print ? `${styles.strip} ${styles.print}` : styles.strip}
    >
      {entries.map(({ chord, diagram }) => {
        if (!diagram) {
          return (
            <div key={chord} className={styles.card} data-diagram-card="">
              <bdi dir="ltr">{chord}</bdi>
              <span className={styles.none} dir="auto">
                {labels.noDiagram}
              </span>
            </div>
          );
        }
        const total = diagram.voicings.length;
        const index = Math.min(Math.max(current(chord), 0), total - 1);
        return (
          <div key={chord} className={styles.card} data-diagram-card="">
            <ChordDiagram diagram={diagram} voicing={index} />
            {!print && total > 1 ? (
              <div className={styles.controls}>
                <button
                  type="button"
                  aria-label={labels.previousVoicing}
                  onClick={() => change(chord, (index - 1 + total) % total)}
                >
                  ‹
                </button>
                <span aria-live="polite">
                  {labels.voicingOf(index + 1, total)}
                </span>
                <button
                  type="button"
                  aria-label={labels.nextVoicing}
                  onClick={() => change(chord, (index + 1) % total)}
                >
                  ›
                </button>
              </div>
            ) : null}
          </div>
        );
      })}
    </section>
  );
}
