import { describe, expect, it } from "vitest";
import { chordDiagram, songChordDiagrams } from "./lookup";
import { parseSong } from "../song";

describe("chordDiagram", () => {
  it.each([
    ["C", "C", "major"],
    ["Am", "A", "minor"],
    ["G7", "G", "7"],
    ["F#m", "F#", "minor"],
    ["Bbmaj7", "Bb", "maj7"],
    ["Db", "C#", "major"],
    ["C6/9", "C", "69"],
  ])("%s -> %s %s", (chord, key, suffix) => {
    const d = chordDiagram(chord);
    expect(d).not.toBeNull();
    expect(d?.chord).toBe(chord);
    expect(d?.dbKey).toBe(key);
    expect(d?.dbSuffix).toBe(suffix);
    expect(d?.bassIgnored).toBe(false);
    expect(d?.voicings.length).toBeGreaterThan(0);
  });

  it("uses slash data when present", () => {
    const d = chordDiagram("C/E");
    expect(d?.dbSuffix).toBe("/E");
    expect(d?.bassIgnored).toBe(false);
    expect(chordDiagram("Am/B")?.dbSuffix).toBe("m/B");
  });

  it("falls back to the base chord for a slash without data", () => {
    const d = chordDiagram("Am7/G");
    expect(d?.dbSuffix).toBe("m7");
    expect(d?.bassIgnored).toBe(true);
  });

  it("returns null for unknown suffixes and unparseable input", () => {
    expect(chordDiagram("Cmaj13#11")).toBeNull();
    for (const bad of ["N.C.", "x", ""]) expect(chordDiagram(bad)).toBeNull();
  });

  it("converts barres for F major", () => {
    const d = chordDiagram("F");
    const full = d?.voicings.find((v) => v.capo);
    expect(full?.frets).toEqual([1, 3, 3, 2, 1, 1]);
    expect(full?.baseFret).toBe(1);
    expect(full?.barres).toEqual([{ fret: 1, fromString: 6, toString: 1 }]);
  });

  it("makes frets relative to a raised baseFret", () => {
    const d = chordDiagram("F");
    const high = d?.voicings.find((v) => v.baseFret > 1);
    expect(high).toBeDefined();
    expect(Math.max(...(high?.frets ?? []))).toBeLessThanOrEqual(4);
  });

  it("keeps 6 frets and 6 fingers everywhere", () => {
    for (const c of ["C", "Am", "G7", "F", "Bm7", "Dsus4"]) {
      for (const v of chordDiagram(c)?.voicings ?? []) {
        expect(v.frets).toHaveLength(6);
        expect(v.fingers).toHaveLength(6);
        expect(v.baseFret).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("keeps the thumb fingering", () => {
    const fingers = chordDiagram("C6")?.voicings.map((v) => v.fingers);
    expect(fingers).toContainEqual(["T", 0, 3, 2, 4, 1]);
  });

  it("keeps the upstream voicing order", () => {
    // Upstream lists the four-string F first, ahead of the full barre.
    expect(chordDiagram("F")?.voicings[0]?.frets).toEqual([-1, -1, 3, 2, 1, 1]);
  });

  it("returns deeply frozen results", () => {
    const d = chordDiagram("F");
    const barred = d?.voicings.find((v) => v.barres.length > 0);
    if (!d || !barred) throw new Error("no barred F voicing");
    for (const o of [
      d,
      d.voicings,
      barred,
      barred.frets,
      barred.fingers,
      barred.barres,
      barred.barres[0],
    ])
      expect(Object.isFrozen(o)).toBe(true);
    expect(() => {
      (barred.fingers as number[])[0] = 4;
    }).toThrow(TypeError);
  });

  it("memoization returns identical results", () => {
    expect(chordDiagram("Em")).toBe(chordDiagram("Em"));
    expect(chordDiagram("Q")).toBeNull();
    expect(chordDiagram("Q")).toBeNull();
  });
});

describe("songChordDiagrams", () => {
  it("lists distinct chords in first-appearance order", () => {
    const { song } = parseSong("[Am]a [C]b [Am]c [Zz]d");
    const r = songChordDiagrams(song);
    expect(r.map((x) => x.chord)).toEqual(["Am", "C", "Zz"]);
    expect(r[0]?.diagram?.dbSuffix).toBe("minor");
    expect(r[2]?.diagram).toBeNull();
  });
});
