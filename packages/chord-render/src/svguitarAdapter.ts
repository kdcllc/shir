import type { ChordVoicing } from "chord-core";

export type SvguitarFinger = [number, number | "x", { text?: string }?];
export interface SvguitarBarre {
  fromString: number;
  toString: number;
  fret: number;
}
export interface SvguitarChord {
  fingers: SvguitarFinger[];
  barres: SvguitarBarre[];
  position: number;
}

/**
 * Converts a chord-core voicing to svguitar input (svguitar string 1 = high E). Muted strings
 * become "x", open strings fret 0, finger numbers and the thumb ("T") become text labels. A finger already drawn
 * by a barre is not repeated.
 */
export function toSvguitarChord(voicing: ChordVoicing): SvguitarChord {
  const barres: SvguitarBarre[] = voicing.barres.map((b) => ({
    fromString: b.fromString,
    toString: b.toString,
    fret: b.fret,
  }));
  const fingers: SvguitarFinger[] = [];
  voicing.frets.forEach((fret, i) => {
    const string = voicing.frets.length - i;
    if (fret < 0) {
      fingers.push([string, "x"]);
      return;
    }
    if (fret === 0) {
      fingers.push([string, 0]);
      return;
    }
    const covered = barres.some(
      (b) =>
        b.fret === fret &&
        string <= Math.max(b.fromString, b.toString) &&
        string >= Math.min(b.fromString, b.toString),
    );
    if (covered) return;
    const finger = voicing.fingers[i] ?? 0;
    fingers.push(
      finger === "T" || finger > 0
        ? [string, fret, { text: String(finger) }]
        : [string, fret],
    );
  });
  return { fingers, barres, position: voicing.baseFret };
}
