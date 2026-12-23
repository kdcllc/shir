import { noteToPitchClass } from "../chord";

/** chords-db key spelling by pitch class. */
export const DB_KEYS = [
  "C",
  "C#",
  "D",
  "Eb",
  "E",
  "F",
  "F#",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
] as const;

/** Map a note name (any enharmonic spelling) to its chords-db key; null when unparseable. */
export function dbKeyForNote(note: string): string | null {
  const pc = noteToPitchClass(note);
  return pc === null ? null : (DB_KEYS[pc] ?? null);
}

/** Chord suffix text -> chords-db suffix. Nothing outside this table resolves. */
export const SUFFIX_TO_DB: Readonly<Record<string, string>> = {
  "": "major",
  m: "minor",
  min: "minor",
  "-": "minor",
  "7": "7",
  m7: "m7",
  maj7: "maj7",
  M7: "maj7",
  Δ7: "maj7",
  "6": "6",
  m6: "m6",
  "69": "69",
  "6/9": "69",
  "9": "9",
  m9: "m9",
  maj9: "maj9",
  add9: "add9",
  madd9: "madd9",
  "11": "11",
  m11: "m11",
  "13": "13",
  sus2: "sus2",
  sus4: "sus4",
  sus: "sus4",
  "7sus4": "7sus4",
  dim: "dim",
  "°": "dim",
  dim7: "dim7",
  "°7": "dim7",
  aug: "aug",
  "+": "aug",
  "7#5": "aug7",
  aug7: "aug7",
  "+7": "aug7",
  m7b5: "m7b5",
  ø: "m7b5",
  "7b5": "7b5",
  "7b9": "7b9",
  "7#9": "7#9",
  mmaj7: "mmaj7",
  mM7: "mmaj7",
};

/** chords-db suffix for a chord suffix text; null when not in the table. */
export function dbSuffixFor(suffix: string): string | null {
  return Object.hasOwn(SUFFIX_TO_DB, suffix)
    ? (SUFFIX_TO_DB[suffix] as string)
    : null;
}
