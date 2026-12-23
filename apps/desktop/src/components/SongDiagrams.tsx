import { DiagramStrip } from "chord-render";
import { songChordDiagrams, type SongModel } from "chord-core";
import { useId, useMemo, useState } from "react";
import { useT } from "../i18n";
import styles from "./SongDiagrams.module.css";

export interface SongDiagramsProps {
  song: SongModel;
  shown: boolean;
  onToggle: () => void;
}

/** Collapsible chord-diagram strip for the viewed song (screen only; print has its own strip). */
export function SongDiagrams({ song, shown, onToggle }: SongDiagramsProps) {
  const t = useT();
  const bodyId = useId();
  const [voicings, setVoicings] = useState<Record<string, number>>({});
  const entries = useMemo(() => songChordDiagrams(song), [song]);
  if (entries.length === 0) return null;

  return (
    <section data-ui-chrome className={styles.root}>
      <div className={styles.row}>
        <h3 className={styles.heading}>{t("diagramsHeading")}</h3>
        <button
          type="button"
          data-testid="diagram-toggle"
          aria-expanded={shown}
          aria-controls={bodyId}
          onClick={onToggle}
        >
          {t(shown ? "diagramsHide" : "diagramsShow")}
        </button>
      </div>
      <div id={bodyId} className={styles.body} hidden={!shown}>
        {shown && (
          <div data-testid="song-diagrams">
            <DiagramStrip
              entries={entries}
              labels={{
                region: t("diagramsHeading"),
                noDiagram: t("diagramNone"),
                previousVoicing: t("diagramPrevious"),
                nextVoicing: t("diagramNext"),
                voicingOf: (n, total) => t("diagramVoicing", { n, total }),
              }}
              voicings={voicings}
              onVoicingChange={(chord, index) =>
                setVoicings((s) => ({ ...s, [chord]: index }))
              }
            />
          </div>
        )}
      </div>
    </section>
  );
}
