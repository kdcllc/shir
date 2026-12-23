import { chordDiagram } from "chord-core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ChordDiagram } from "./ChordDiagram";

const c = chordDiagram("C");
if (!c) throw new Error("no C diagram");

describe("ChordDiagram", () => {
  it("renders an ltr figure with a labelled img, svg and caption", () => {
    const { container } = render(<ChordDiagram diagram={c} />);
    const fig = container.querySelector("figure");
    expect(fig).toHaveAttribute("data-chord-diagram", "C");
    expect(fig).toHaveAttribute("dir", "ltr");
    expect(
      screen.getByRole("img", { name: "C" }).querySelector("svg"),
    ).not.toBeNull();
    expect(container.querySelector("figcaption bdi")).toHaveAttribute(
      "dir",
      "ltr",
    );
  });

  it("uses a custom label and clamps the voicing", () => {
    const { container } = render(
      <ChordDiagram diagram={c} label="Do" voicing={99} />,
    );
    expect(screen.getByRole("img", { name: "Do" })).toBeInTheDocument();
    expect(container.querySelectorAll("svg")).toHaveLength(1);
  });

  it("redraws on voicing change and clears on unmount", () => {
    const { container, rerender, unmount } = render(
      <ChordDiagram diagram={c} voicing={0} />,
    );
    const before = container.querySelector("svg")?.innerHTML;
    rerender(<ChordDiagram diagram={c} voicing={1} />);
    expect(container.querySelectorAll("svg")).toHaveLength(1);
    expect(container.querySelector("svg")?.innerHTML).not.toBe(before);
    const host = container.querySelector('[role="img"]');
    unmount();
    expect(host?.childElementCount).toBe(0);
  });
});
