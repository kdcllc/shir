/* eslint-disable react-refresh/only-export-components -- the context is shared by SongView and ChordSymbol */
import type { ChordDiagramData } from "chord-core";
import { createContext, type CSSProperties, useContext } from "react";
import { ChordDiagram } from "./ChordDiagram";
import styles from "./ChordPopover.module.css";

/** Opt-in chord popover configuration for `SongView`. Labels come in through props (no i18n here). */
export interface ChordPopoverConfig {
  lookup: (chord: string) => ChordDiagramData | null;
  labels: { noDiagram: string };
}

export interface ChordPopoverProps {
  id: string;
  chord: string;
  diagram: ChordDiagramData | null;
  labels: { noDiagram: string };
  style?: CSSProperties;
}

/** Tooltip showing one chord diagram. Chrome: hidden in print via `data-ui-chrome`. */
export function ChordPopover({
  id,
  chord,
  diagram,
  labels,
  style,
}: ChordPopoverProps) {
  return (
    <div
      role="tooltip"
      data-chord-popover=""
      data-ui-chrome=""
      id={id}
      dir="ltr"
      className={styles.popover}
      style={style}
    >
      {diagram ? (
        <ChordDiagram diagram={diagram} />
      ) : (
        <span className={styles.none}>
          <bdi dir="ltr">{chord}</bdi> {labels.noDiagram}
        </span>
      )}
    </div>
  );
}

/** Shared popover state handed from `SongView` to every `ChordSymbol`. */
export interface ChordPopoverControl {
  openEl: HTMLElement | null;
  /** Id of the ChordSymbol that opened it. */
  openId: string | null;
  popoverId: string;
  open(el: HTMLElement, id: string): void;
  close(el?: HTMLElement): void;
}

export const ChordPopoverContext = createContext<ChordPopoverControl | null>(
  null,
);

export function useChordPopover(): ChordPopoverControl | null {
  return useContext(ChordPopoverContext);
}
