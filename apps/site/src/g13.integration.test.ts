import { parseSong, songChordDiagrams } from "chord-core";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SCREENSHOTS, screenshotPath } from "./app/screenshots";

const siteRoot = path.resolve(import.meta.dirname, "..");
const demo = (lang: "en" | "he"): string =>
  readFileSync(path.join(siteRoot, `src/app/demo/demo.${lang}.cho`), "utf8");

describe("site demo songs", () => {
  for (const lang of ["en", "he"] as const) {
    it(`${lang}: every chord resolves to a diagram`, () => {
      const entries = songChordDiagrams(parseSong(demo(lang)).song);
      expect(entries.length).toBeGreaterThan(0);
      expect(entries.filter((e) => e.diagram === null)).toEqual([]);
      for (const e of entries) expect(e.diagram?.chord).toBe(e.chord);
    });
  }
});

describe("site screenshots", () => {
  it("lists every screenshot name", () => {
    expect([...SCREENSHOTS].sort()).toEqual(
      ["about", "diagrams", "editor", "library", "setlist"].sort(),
    );
  });
  for (const name of SCREENSHOTS) {
    for (const lang of ["en", "he"] as const) {
      it(`${name}-${lang}.png exists and is a non-empty PNG`, () => {
        const file = path.join(siteRoot, "public", screenshotPath(name, lang));
        expect(existsSync(file)).toBe(true);
        expect(statSync(file).size).toBeGreaterThan(1000);
        expect(readFileSync(file).subarray(1, 4).toString("latin1")).toBe(
          "PNG",
        );
      });
    }
  }
});
