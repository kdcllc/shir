import { cleanup, fireEvent, render } from "@testing-library/react";
import {
  chordDiagram,
  parseSong,
  songChordDiagrams,
  viewSong,
} from "chord-core";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ALL_FIXTURE_NAMES, DIAGRAM_FIXTURE_NAMES } from "test-fixtures";
import { afterEach, describe, expect, it } from "vitest";
import { ChordDiagram } from "./ChordDiagram";
import { DiagramStrip } from "./DiagramStrip";
import { SongView } from "./SongView";
import { readFixture } from "./test/fixtures";

const DIAGRAM_DIR = path.resolve(
  import.meta.dirname,
  "../../test-fixtures/fixtures/diagram",
);
const source = (name: string): string =>
  (DIAGRAM_FIXTURE_NAMES as readonly string[]).includes(name)
    ? readFileSync(path.join(DIAGRAM_DIR, `${name}.cho`), "utf8")
    : readFixture(name);

const labels = {
  region: "Chord diagrams",
  noDiagram: "No diagram",
  previousVoicing: "Previous",
  nextVoicing: "Next",
  voicingOf: (n: number, total: number) => `${n} of ${total}`,
};
const NAMES = [...DIAGRAM_FIXTURE_NAMES, ...ALL_FIXTURE_NAMES];

afterEach(cleanup);

describe("diagram pipeline: fixture -> chord-core -> DiagramStrip", () => {
  for (const name of NAMES) {
    for (const t of [-2, 0, 3]) {
      for (const c of [0, 2]) {
        it(`${name} t=${t} capo=${c}: one card per distinct chord`, () => {
          const { song } = viewSong(parseSong(source(name)).song, {
            transpose: t,
            capo: c,
          });
          const entries = songChordDiagrams(song);
          expect(new Set(entries.map((e) => e.chord)).size).toBe(
            entries.length,
          );
          const { container } = render(
            <DiagramStrip entries={entries} labels={labels} />,
          );
          const cards = container.querySelectorAll("[data-diagram-card]");
          expect(cards.length).toBe(entries.length);
          const missing = entries.filter((e) => e.diagram === null).length;
          const none = [...cards].filter((card) =>
            card.textContent?.includes("No diagram"),
          ).length;
          expect(none).toBe(missing);
          expect(
            container.querySelectorAll("svg").length,
          ).toBeGreaterThanOrEqual(entries.length - missing);
        });
      }
    }
  }

  it("the diagram fixtures yield at least one diagram and are non-empty", () => {
    for (const name of DIAGRAM_FIXTURE_NAMES) {
      const entries = songChordDiagrams(parseSong(source(name)).song);
      expect(entries.length).toBeGreaterThan(0);
      expect(entries.some((e) => e.diagram !== null)).toBe(true);
    }
  });

  it("transposing changes the chord set the strip shows", () => {
    const song = parseSong(source("diagram_chords_mixed")).song;
    const a = songChordDiagrams(viewSong(song, { transpose: 0 }).song);
    const b = songChordDiagrams(viewSong(song, { transpose: 3 }).song);
    expect(b.map((e) => e.chord)).not.toEqual(a.map((e) => e.chord));
  });
});

describe("thumb voicing", () => {
  it("draws a T label in the diagram SVG", () => {
    // A vendored chords-db voicing fretted with the thumb.
    const diagram = ["7", "9", "maj7", "11", "13", "6", "69", "7b9", ""]
      .map((suffix) => chordDiagram(`C${suffix}`))
      .find((d) => d?.voicings.some((v) => v.fingers.includes("T")));
    if (!diagram) throw new Error("no thumb voicing found");
    const voicing = diagram.voicings.findIndex((v) => v.fingers.includes("T"));
    const { container } = render(
      <ChordDiagram diagram={diagram} voicing={voicing} />,
    );
    const texts = [...container.querySelectorAll("svg text")].map((t) =>
      t.textContent?.trim(),
    );
    expect(texts).toContain("T");
  });
});

describe("SongView with chordPopover", () => {
  it("keeps the [data-line] count and text, and opens a popover on focus", () => {
    const song = viewSong(parseSong(source("diagram_chords_mixed")).song).song;
    const plain = render(<SongView song={song} />);
    const baseLines = [...plain.container.querySelectorAll("[data-line]")].map(
      (l) => l.textContent,
    );
    plain.unmount();
    const withPop = render(
      <SongView
        song={song}
        chordPopover={{
          lookup: (chord) =>
            songChordDiagrams(song).find((e) => e.chord === chord)?.diagram ??
            null,
          labels: { noDiagram: "No diagram" },
        }}
      />,
    );
    const popLines = [...withPop.container.querySelectorAll("[data-line]")].map(
      (l) => l.textContent,
    );
    expect(popLines.length).toBe(baseLines.length);
    expect(popLines).toEqual(baseLines);
    const chord = withPop.container.querySelector(".chord");
    expect(chord).not.toBeNull();
    fireEvent.focus(chord as Element);
    expect(
      [...withPop.container.querySelectorAll("[data-line]")].map(
        (l) => l.textContent,
      ),
    ).toEqual(baseLines);
  });
});
