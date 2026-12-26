import type { ChordVoicing } from "chord-core";
import { describe, expect, it } from "vitest";
import { toSvguitarChord } from "./svguitarAdapter";

const v = (p: Partial<ChordVoicing>): ChordVoicing => ({
  frets: [-1, 3, 2, 0, 1, 0],
  fingers: [0, 3, 2, 0, 1, 0],
  baseFret: 1,
  barres: [],
  capo: false,
  ...p,
});

describe("toSvguitarChord", () => {
  it("maps an open C: string 6 muted, open strings fret 0, finger text", () => {
    const c = toSvguitarChord(v({}));
    expect(c.position).toBe(1);
    expect(c.barres).toEqual([]);
    expect(c.fingers).toEqual([
      [6, "x"],
      [5, 3, { text: "3" }],
      [4, 2, { text: "2" }],
      [3, 0],
      [2, 1, { text: "1" }],
      [1, 0],
    ]);
  });

  it("keeps the F barre and does not repeat covered fingers", () => {
    const c = toSvguitarChord(
      v({
        frets: [1, 3, 3, 2, 1, 1],
        fingers: [1, 3, 4, 2, 1, 1],
        barres: [{ fret: 1, fromString: 6, toString: 1 }],
        capo: true,
      }),
    );
    expect(c.barres).toEqual([{ fromString: 6, toString: 1, fret: 1 }]);
    expect(c.fingers).toEqual([
      [5, 3, { text: "3" }],
      [4, 3, { text: "4" }],
      [3, 2, { text: "2" }],
    ]);
  });

  it("emits x for each muted string (D)", () => {
    const c = toSvguitarChord(
      v({ frets: [-1, -1, 0, 2, 3, 2], fingers: [0, 0, 0, 1, 3, 2] }),
    );
    expect(c.fingers.slice(0, 2)).toEqual([
      [6, "x"],
      [5, "x"],
    ]);
    expect(c.fingers[2]).toEqual([4, 0]);
    expect(c.fingers[5]).toEqual([1, 2, { text: "2" }]);
  });

  it("labels a thumb finger T", () => {
    const c = toSvguitarChord(
      v({ frets: [1, 3, 2, 0, 1, 0], fingers: ["T", 3, 2, 0, 1, 0] }),
    );
    expect(c.fingers[0]).toEqual([6, 1, { text: "T" }]);
  });

  it("passes baseFret > 1 as position with relative frets", () => {
    const c = toSvguitarChord(
      v({
        frets: [1, 3, 3, 2, 1, 1],
        fingers: [1, 3, 4, 2, 1, 1],
        baseFret: 5,
        barres: [{ fret: 1, fromString: 6, toString: 1 }],
      }),
    );
    expect(c.position).toBe(5);
    expect(c.barres[0]?.fret).toBe(1);
    expect(c.fingers[0]).toEqual([5, 3, { text: "3" }]);
  });
});
