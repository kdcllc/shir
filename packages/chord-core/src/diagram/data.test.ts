import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import data from "./guitar.json" with { type: "json" };
import provenance from "./guitar.provenance.json" with { type: "json" };
import { CHORDS_DB_COMMIT, chordDiagram } from "./lookup";
import { DB_KEYS } from "./names";

interface Entry {
  suffix: string;
  voicings: { frets: number[]; fingers: (number | string)[] }[];
}
const chords = (data as unknown as { chords: Record<string, Entry[]> }).chords;

describe("vendored chords-db data", () => {
  it("provenance commit matches the constant and docs/STACK.md", () => {
    expect(provenance.commit).toBe(CHORDS_DB_COMMIT);
    expect(provenance.trimmed).toBe(true);
    const stack = readFileSync(
      join(import.meta.dirname, "..", "..", "..", "..", "docs", "STACK.md"),
      "utf8",
    );
    const row = stack.split("\n").find((l) => l.includes("tabsy-gr/chords-db"));
    expect(row).toContain(CHORDS_DB_COMMIT);
  });

  it("every key has major and minor", () => {
    const keys = (data as unknown as { keys: string[] }).keys;
    expect(keys).toHaveLength(12);
    for (const k of keys) {
      const suffixes = (chords[k] ?? []).map((e) => e.suffix);
      expect(suffixes).toContain("major");
      expect(suffixes).toContain("minor");
    }
  });

  it("every voicing has 6 frets and 6 fingers", () => {
    for (const list of Object.values(chords))
      for (const e of list)
        for (const v of e.voicings) {
          expect(v.frets).toHaveLength(6);
          expect(v.fingers).toHaveLength(6);
        }
  });

  it("keeps at least one thumb fingering", () => {
    const thumbs = Object.values(chords)
      .flatMap((list) => list.flatMap((e) => e.voicings))
      .filter((v) => v.fingers.includes("T"));
    expect(thumbs.length).toBeGreaterThan(0);
  });

  it("every resolved voicing has clean numeric fields", () => {
    let count = 0;
    for (const key of DB_KEYS) {
      for (const e of chords[key] ?? []) {
        const stem = e.suffix;
        const symbol =
          key + (stem === "major" ? "" : stem === "minor" ? "m" : stem);
        // Resolve straight from the table where the suffix has a chord spelling.
        const d = chordDiagram(symbol);
        if (d === null || d.dbSuffix !== stem) continue;
        for (const v of d.voicings) {
          count++;
          for (const f of v.fingers) {
            expect(
              f === "T" || (Number.isInteger(f) && f >= 0 && f <= 4),
              `${symbol} finger ${String(f)}`,
            ).toBe(true);
          }
          for (const f of v.frets)
            expect(Number.isInteger(f) && f >= -1).toBe(true);
          for (const b of v.barres) {
            expect(b.toString).toBeGreaterThanOrEqual(1);
            expect(b.toString).toBeLessThanOrEqual(b.fromString);
            expect(b.fromString).toBeLessThanOrEqual(6);
          }
        }
      }
    }
    expect(count).toBeGreaterThan(1000);
  });
});
