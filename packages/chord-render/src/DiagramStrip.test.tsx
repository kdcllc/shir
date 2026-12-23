import { chordDiagram } from "chord-core";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DiagramStrip, type DiagramStripLabels } from "./DiagramStrip";

const labels: DiagramStripLabels = {
  region: "Chords",
  noDiagram: "No diagram",
  previousVoicing: "Previous",
  nextVoicing: "Next",
  voicingOf: (n, t) => `${n} of ${t}`,
};
const c = chordDiagram("C");
const g = chordDiagram("G");
if (!c || !g) throw new Error("missing diagrams");
const entries = [
  { chord: "C", diagram: c },
  { chord: "X9", diagram: null },
  { chord: "G", diagram: g },
];

describe("DiagramStrip", () => {
  it("renders nothing for empty entries", () => {
    const { container } = render(<DiagramStrip entries={[]} labels={labels} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("screen variant: chrome section, cards in order, no-diagram card", () => {
    const { container } = render(
      <DiagramStrip entries={entries} labels={labels} />,
    );
    const s = screen.getByRole("region", { name: "Chords" });
    expect(s).toHaveAttribute("data-diagram-strip", "screen");
    expect(s).toHaveAttribute("data-ui-chrome");
    const cards = [...container.querySelectorAll("[data-diagram-card]")];
    expect(cards.map((x) => x.querySelector("bdi")?.textContent)).toEqual([
      "C",
      "X9",
      "G",
    ]);
    expect(cards[1]).toHaveTextContent("No diagram");
  });

  it("cycles voicings with wrap-around (internal state)", () => {
    render(<DiagramStrip entries={[entries[0]!]} labels={labels} />);
    const total = c.voicings.length;
    expect(screen.getByText(`1 of ${total}`)).toHaveAttribute(
      "aria-live",
      "polite",
    );
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(screen.getByText(`${total} of ${total}`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText(`1 of ${total}`)).toBeInTheDocument();
  });

  it("is controlled when voicings is given", () => {
    const onChange = vi.fn();
    render(
      <DiagramStrip
        entries={[entries[0]!]}
        labels={labels}
        voicings={{ C: 1 }}
        onVoicingChange={onChange}
      />,
    );
    const total = c.voicings.length;
    expect(screen.getByText(`2 of ${total}`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onChange).toHaveBeenCalledWith("C", 2 % total);
    expect(screen.getByText(`2 of ${total}`)).toBeInTheDocument();
  });

  it("print variant has no chrome, buttons or live region", () => {
    const { container } = render(
      <DiagramStrip entries={entries} labels={labels} variant="print" />,
    );
    const s = container.querySelector("[data-diagram-strip]");
    expect(s).toHaveAttribute("data-diagram-strip", "print");
    expect(s).not.toHaveAttribute("data-ui-chrome");
    expect(container.querySelector("button")).toBeNull();
    expect(container.querySelector("[aria-live]")).toBeNull();
    expect(container.querySelectorAll("svg").length).toBe(2);
  });
});
