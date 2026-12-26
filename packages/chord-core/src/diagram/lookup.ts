import { parseChord } from "../chord";
import { songChords } from "../edit";
import type { SongModel } from "../model";
import guitarData from "./guitar.json" with { type: "json" };
import { dbKeyForNote, dbSuffixFor } from "./names";
import type {
  ChordDiagramData,
  ChordFinger,
  ChordVoicing,
  DiagramBarre,
} from "./types";

/** Pinned chords-db commit the vendored data comes from. */
export const CHORDS_DB_COMMIT = "43f8b4a7ba7b61b90bb48f8721ae918a4f421d64";

interface RawVoicing {
  frets: number[];
  fingers: (number | string)[];
  barres?: number[];
  capo?: boolean;
}
interface RawEntry {
  key: string;
  suffix: string;
  voicings: RawVoicing[];
}

// Vendored schema (see scripts/diagrams/vendor-chords-db.mjs): chords is keyed
// by chords-db key; frets are absolute, so baseFret is derived here.
const CHORDS = (guitarData as unknown as { chords: Record<string, RawEntry[]> })
  .chords;

function findEntry(key: string, suffix: string): RawEntry | undefined {
  return CHORDS[key]?.find((e) => e.suffix === suffix);
}

function toFinger(f: number | string): ChordFinger {
  switch (f) {
    case 1:
    case 2:
    case 3:
    case 4:
    case "T":
      return f;
    default:
      return 0;
  }
}

/** Freezes a value and everything reachable from it (memoized results are shared). */
function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

function convertVoicing(raw: RawVoicing): ChordVoicing {
  const pressed = raw.frets.filter((f) => f > 0);
  const maxFret = pressed.length > 0 ? Math.max(...pressed) : 0;
  const baseFret = maxFret > 4 ? Math.min(...pressed) : 1;
  const rel = (f: number): number => (f > 0 ? f - baseFret + 1 : f);
  const barres: DiagramBarre[] = [];
  for (const b of raw.barres ?? []) {
    const idx: number[] = [];
    raw.frets.forEach((f, i) => {
      if (f === b) idx.push(i);
    });
    if (idx.length === 0) continue;
    barres.push({
      fret: rel(b),
      fromString: 6 - Math.min(...idx),
      toString: 6 - Math.max(...idx),
    });
  }
  return {
    frets: raw.frets.map(rel),
    fingers: raw.fingers.map(toFinger),
    baseFret,
    barres,
    capo: raw.capo === true,
  };
}

function resolve(chord: string): ChordDiagramData | null {
  let parsed = parseChord(chord);
  if (parsed === null) {
    // "6/9" collides with the slash-bass syntax; accept it explicitly.
    const m = /^([A-G](?:#|b)?)6\/9$/.exec(chord);
    if (m === null) return null;
    parsed = { root: m[1] as string, suffix: "6/9" };
  }
  const dbKey = dbKeyForNote(parsed.root);
  const baseSuffix = dbSuffixFor(parsed.suffix);
  if (dbKey === null || baseSuffix === null) return null;
  const base = findEntry(dbKey, baseSuffix);
  let entry = base;
  let bassIgnored = false;
  if (parsed.bass !== undefined) {
    const bassKey = dbKeyForNote(parsed.bass);
    const stem =
      baseSuffix === "major" ? "" : baseSuffix === "minor" ? "m" : baseSuffix;
    const slash =
      bassKey === null ? undefined : findEntry(dbKey, `${stem}/${bassKey}`);
    if (slash !== undefined) entry = slash;
    else bassIgnored = true;
  }
  if (entry === undefined || entry.voicings.length === 0) return null;
  return {
    chord,
    dbKey,
    dbSuffix: entry.suffix,
    bassIgnored,
    voicings: entry.voicings.map(convertVoicing),
  };
}

const memo = new Map<string, ChordDiagramData | null>();

/** Guitar fingerings for a chord symbol, or null when unknown. Offline, synchronous. */
export function chordDiagram(chord: string): ChordDiagramData | null {
  if (memo.has(chord)) return memo.get(chord) ?? null;
  const result = deepFreeze(resolve(chord));
  memo.set(chord, result);
  return result;
}

/** One entry per distinct chord of the song, first-appearance order. */
export function songChordDiagrams(
  song: SongModel,
): { chord: string; diagram: ChordDiagramData | null }[] {
  return songChords(song).map((chord) => ({
    chord,
    diagram: chordDiagram(chord),
  }));
}
