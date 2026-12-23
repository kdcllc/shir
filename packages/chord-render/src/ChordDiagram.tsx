import type { ChordDiagramData } from "chord-core";
import { SVGuitarChord } from "svguitar";
import { useLayoutEffect, useRef } from "react";
import styles from "./ChordDiagram.module.css";
import { toSvguitarChord } from "./svguitarAdapter";

export interface ChordDiagramProps {
  diagram: ChordDiagramData;
  /** Voicing index; default 0, clamped to range. */
  voicing?: number;
  /** CSS px width; default 96. */
  size?: number;
  /** Accessible name; default `diagram.chord`. */
  label?: string;
}

/** One guitar chord diagram drawn by SVGuitar; LTR-isolated, colored by `currentColor`. */
export function ChordDiagram({
  diagram,
  voicing = 0,
  size = 96,
  label,
}: ChordDiagramProps) {
  const host = useRef<HTMLDivElement>(null);
  const last = diagram.voicings.length - 1;
  const index = Math.min(Math.max(Math.trunc(voicing) || 0, 0), last);
  const chosen = diagram.voicings[index];

  useLayoutEffect(() => {
    const el = host.current;
    if (!el || !chosen) return;
    const { fingers, barres, position } = toSvguitarChord(chosen);
    el.replaceChildren();
    new SVGuitarChord(el)
      .configure({
        color: "currentColor",
        backgroundColor: "transparent",
        noPosition: position === 1,
      })
      .chord({ fingers, barres, position })
      .draw();
    return () => {
      el.replaceChildren();
    };
  }, [chosen]);

  return (
    <figure
      data-chord-diagram={diagram.chord}
      dir="ltr"
      className={styles.figure}
      style={{ inlineSize: `${size}px` }}
    >
      <div
        ref={host}
        role="img"
        aria-label={label ?? diagram.chord}
        className={styles.draw}
      />
      <figcaption className={styles.caption}>
        <bdi dir="ltr">{diagram.chord}</bdi>
      </figcaption>
    </figure>
  );
}
