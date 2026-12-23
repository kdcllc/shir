import { chordDiagram } from "chord-core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ChordPopover } from "./ChordPopover";

describe("ChordPopover", () => {
  it("is a tooltip chrome element with a diagram", () => {
    const d = chordDiagram("Am");
    if (!d) throw new Error("no Am");
    render(
      <ChordPopover
        id="p"
        chord="Am"
        diagram={d}
        labels={{ noDiagram: "none" }}
      />,
    );
    const tip = screen.getByRole("tooltip");
    expect(tip).toHaveAttribute("data-ui-chrome");
    expect(tip).toHaveAttribute("data-chord-popover");
    expect(tip.querySelector("svg")).not.toBeNull();
  });

  it("shows the noDiagram text when there is no diagram", () => {
    render(
      <ChordPopover
        id="p"
        chord="Q"
        diagram={null}
        labels={{ noDiagram: "none" }}
      />,
    );
    expect(screen.getByRole("tooltip")).toHaveTextContent("Q none");
  });
});
