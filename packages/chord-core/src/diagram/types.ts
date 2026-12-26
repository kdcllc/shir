/** Barre of a chord diagram. Strings: 1 = high E ... 6 = low E (svguitar numbering). */
export interface DiagramBarre {
  /** Fret relative to `baseFret`, 1-based. */
  fret: number;
  fromString: number;
  toString: number;
}

/** Fretting finger: 0 = none, 1-4 = finger, "T" = thumb. */
export type ChordFinger = 0 | 1 | 2 | 3 | 4 | "T";

/** One fingering of a chord. */
export interface ChordVoicing {
  /** 6 entries, index 0 = low E ... 5 = high E; -1 muted, 0 open, n = fret relative to `baseFret` (1-based). */
  frets: readonly number[];
  /** 6 entries, 0 = none, 1-4 = finger, "T" = thumb. */
  fingers: readonly ChordFinger[];
  /** First fret shown, >= 1. */
  baseFret: number;
  barres: readonly DiagramBarre[];
  /** chords-db `capo: true` (full barre). */
  capo: boolean;
}

/** Diagram lookup result for one chord symbol. */
export interface ChordDiagramData {
  /** The input symbol, verbatim. */
  chord: string;
  /** chords-db key used (C, C#, D, Eb, E, F, F#, G, Ab, A, Bb, B). */
  dbKey: string;
  /** chords-db suffix used (e.g. "major", "minor", "m7", "/E"). */
  dbSuffix: string;
  /** True when a slash chord fell back to its base chord. */
  bassIgnored: boolean;
  /** Non-empty, upstream chords-db array order. */
  voicings: readonly ChordVoicing[];
}
