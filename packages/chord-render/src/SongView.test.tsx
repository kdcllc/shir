import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { chordDiagram } from "chord-core";
import type { SongLine, SongModel } from "chord-core";
import { describe, expect, it, vi } from "vitest";
import type { ChordPopoverConfig } from "./ChordPopover";
import { SongView } from "./SongView";

const allKinds: SongModel = {
  lines: [
    { kind: "meta", name: "title", value: "T" },
    { kind: "remark", text: " note" },
    { kind: "directive", name: "x_custom", value: "v" },
    { kind: "comment", style: "italic", text: "hello" },
    { kind: "section", edge: "start", section: "verse", label: "Verse 1" },
    { kind: "lyric", lyric: "ab", chords: [{ index: 0, chord: "C" }] },
    { kind: "chords", chords: ["G", "Am"] },
    { kind: "empty" },
    { kind: "section", edge: "end", section: "verse" },
    { kind: "section", edge: "start", section: "tab" },
    { kind: "tab", text: "e|--0--|" },
    { kind: "raw", text: "{broken" },
  ],
};

describe("SongView line kinds", () => {
  it("renders exactly the R1 elements in order for all 10 kinds", () => {
    const { container } = render(<SongView song={allKinds} />);
    const lines = [...container.querySelectorAll("[data-line]")];
    expect(lines.map((l) => l.getAttribute("data-line"))).toEqual([
      "comment",
      "section",
      "lyric",
      "chords",
      "empty",
      "section",
      "tab",
      "raw",
    ]);
    expect(lines[0]?.getAttribute("data-style")).toBe("italic");
    expect(lines[1]?.textContent).toBe("Verse 1");
    expect(lines[1]?.getAttribute("data-section")).toBe("verse");
    expect(lines[6]?.getAttribute("dir")).toBe("ltr");
    expect(lines[7]?.getAttribute("dir")).toBe("auto");
    expect(container.textContent).not.toContain("note");
    expect(container.textContent).not.toContain("x_custom");
  });

  it("renders a Hebrew comment with dir=auto", () => {
    const { container } = render(
      <SongView
        song={{
          lines: [{ kind: "comment", style: "normal", text: "שלום עולם" }],
        }}
      />,
    );
    const p = container.querySelector('[data-line="comment"]');
    expect(p?.getAttribute("dir")).toBe("auto");
    expect(p?.textContent).toBe("שלום עולם");
  });

  it("keeps leading spaces of a tab line", () => {
    const { container } = render(
      <SongView song={{ lines: [{ kind: "tab", text: "   e|-1-|" }] }} />,
    );
    expect(container.querySelector('[data-line="tab"]')?.textContent).toBe(
      "   e|-1-|",
    );
  });

  it("shows the section name when there is no label", () => {
    const { container } = render(
      <SongView
        song={{
          lines: [{ kind: "section", edge: "start", section: "chorus" }],
        }}
      />,
    );
    expect(container.querySelector('[data-line="section"]')?.textContent).toBe(
      "chorus",
    );
  });

  describe("section label direction (N15)", () => {
    const section = (label: string): SongLine => ({
      kind: "section",
      edge: "start",
      section: "chorus",
      label,
    });
    const labelOf = (song: SongModel) => {
      const { container } = render(<SongView song={song} />);
      const p = container.querySelector('[data-line="section"]');
      if (!p) throw new Error("no section label");
      return p;
    };

    it("takes the explicit song direction and isolates the label", () => {
      const p = labelOf({
        direction: "rtl",
        lines: [
          section("Chorus"),
          { kind: "lyric", lyric: "hello", chords: [] },
        ],
      });
      expect(p.getAttribute("dir")).toBe("rtl");
      expect(p.children).toHaveLength(1);
      expect(p.firstElementChild?.tagName).toBe("BDI");
      expect(p.firstElementChild?.textContent).toBe("Chorus");
    });

    it("resolves a directive-less Hebrew song to rtl", () => {
      const p = labelOf({
        lines: [
          section("Chorus"),
          { kind: "lyric", lyric: "שלום עולם", chords: [] },
        ],
      });
      expect(p.getAttribute("dir")).toBe("rtl");
      expect(p.firstElementChild?.tagName).toBe("BDI");
    });

    it("resolves a directive-less English song with a Hebrew label to ltr", () => {
      const p = labelOf({
        lines: [
          section("פזמון"),
          { kind: "lyric", lyric: "hello world", chords: [] },
        ],
      });
      expect(p.getAttribute("dir")).toBe("ltr");
      expect(p.firstElementChild?.tagName).toBe("BDI");
      expect(p.firstElementChild?.textContent).toBe("פזמון");
    });

    it("uses the first lyric line with a strong character, ltr when none", () => {
      expect(
        labelOf({
          lines: [
            section("Chorus"),
            { kind: "lyric", lyric: "123 !!", chords: [] },
            { kind: "lyric", lyric: "שלום", chords: [] },
          ],
        }).getAttribute("dir"),
      ).toBe("rtl");
      expect(labelOf({ lines: [section("פזמון")] }).getAttribute("dir")).toBe(
        "ltr",
      );
    });
  });

  it("does not use HTML injection for text", () => {
    const { container } = render(
      <SongView
        song={{
          lines: [{ kind: "raw", text: "<b>x</b>" }],
        }}
      />,
    );
    expect(container.querySelector("b")).toBeNull();
  });

  it("is exhaustive over SongLine kinds (type-level)", () => {
    // @ts-expect-error a fake kind is not a SongLine
    const fake: SongLine = { kind: "nope" };
    expect(fake.kind).toBe("nope");
  });
});

describe("SongView chordPopover", () => {
  const song: SongModel = {
    lines: [
      {
        kind: "lyric",
        lyric: "ab cd",
        chords: [
          { index: 0, chord: "C" },
          { index: 3, chord: "G" },
        ],
      },
      { kind: "chords", chords: ["Am", "X9"] },
    ],
  };
  const popover: ChordPopoverConfig = {
    lookup: (c) => chordDiagram(c),
    labels: { noDiagram: "none" },
  };

  it("leaves the DOM identical when absent", () => {
    const a = render(<SongView song={song} />).container.innerHTML;
    cleanup();
    expect(a).not.toContain("tabindex");
    expect(a).not.toContain("data-chord-popover");
  });

  it("makes chords focusable and opens/closes one popover", () => {
    const { container } = render(
      <SongView song={song} chordPopover={popover} />,
    );
    const chords = [...container.querySelectorAll<HTMLElement>("[data-chord]")];
    expect(chords.every((c) => c.tabIndex === 0)).toBe(true);
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.focus(chords[0]!);
    const tip = screen.getByRole("tooltip");
    expect(tip.querySelector("svg")).not.toBeNull();
    expect(chords[0]).toHaveAttribute("aria-describedby", tip.id);
    expect(chords[1]).not.toHaveAttribute("aria-describedby");
    fireEvent.blur(chords[0]!);
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.pointerEnter(chords[3]!);
    expect(screen.getByRole("tooltip")).toHaveTextContent("X9 none");
    fireEvent.keyDown(chords[3]!, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.pointerEnter(chords[1]!);
    fireEvent.pointerLeave(chords[1]!);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it.each([
    ["clamps to the song's right edge", 250, 220],
    ["clamps to zero", -40, 0],
    ["keeps an in-range position", 100, 100],
  ])("popover left %s", (_name, chordLeft, expected) => {
    const rect = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        const x = this.hasAttribute("data-chord") ? chordLeft : 0;
        return new DOMRect(x, 0, 10, 10);
      });
    const width = vi
      .spyOn(HTMLElement.prototype, "offsetWidth", "get")
      .mockReturnValue(80);
    const client = vi
      .spyOn(Element.prototype, "clientWidth", "get")
      .mockReturnValue(300);
    try {
      const { container } = render(
        <SongView song={song} chordPopover={popover} />,
      );
      fireEvent.focus(container.querySelector("[data-chord]")!);
      expect(screen.getByRole("tooltip").style.left).toBe(`${expected}px`);
    } finally {
      rect.mockRestore();
      width.mockRestore();
      client.mockRestore();
    }
  });

  it("does not change chord-box padding (B4) when a popover opens", () => {
    const boxes = (root: HTMLElement) =>
      [...root.querySelectorAll("[data-chord-box]")].map((b) =>
        b.getAttribute("style"),
      );
    const plain = render(<SongView song={song} />);
    const base = boxes(plain.container);
    cleanup();
    const { container } = render(
      <SongView song={song} chordPopover={popover} />,
    );
    expect(boxes(container)).toEqual(base);
    fireEvent.focus(container.querySelector("[data-chord]")!);
    expect(boxes(container)).toEqual(base);
  });
});
