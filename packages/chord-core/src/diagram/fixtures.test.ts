import { describe, expect, it } from "vitest";
import {
  DIAGRAM_FIXTURE_NAMES,
  readDiagramFixture,
  readDiagramGolden,
} from "test-fixtures";
import { parseSong } from "../song";
import { viewSong } from "../transpose";
import { songChordDiagrams } from "./lookup";

describe("diagram fixtures", () => {
  it.each(DIAGRAM_FIXTURE_NAMES)("%s parses to its golden", (name) => {
    expect(parseSong(readDiagramFixture(name)).song).toEqual(
      readDiagramGolden(name),
    );
  });

  it("resolves every chord except the intentionally unknown one", () => {
    for (const name of DIAGRAM_FIXTURE_NAMES) {
      const { song } = parseSong(readDiagramFixture(name));
      for (const { chord, diagram } of songChordDiagrams(song)) {
        if (chord === "Cmaj13#11") expect(diagram).toBeNull();
        else expect(diagram, chord).not.toBeNull();
      }
    }
  });

  it("lists capo shapes for the Hebrew fixture", () => {
    const { song } = parseSong(readDiagramFixture("diagram_chords_he"));
    expect(song.capo).toBe(2);
    const shapes = songChordDiagrams(viewSong(song).song);
    const am = shapes.find((s) => s.chord === "Gm");
    expect(am?.diagram?.dbKey).toBe("G");
    expect(am?.diagram?.dbSuffix).toBe("minor");
    expect(shapes.map((s) => s.chord)).not.toContain("Am");
  });
});
