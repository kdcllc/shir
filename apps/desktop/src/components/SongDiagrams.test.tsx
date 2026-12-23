import { fireEvent, render, screen } from "@testing-library/react";
import { parseSong } from "chord-core";
import { describe, expect, it, vi } from "vitest";
import { i18n } from "../i18n";
import { STRINGS } from "../strings";
import { HE } from "../i18n/he";
import { SongDiagrams } from "./SongDiagrams";

const withChords = parseSong("{title: T}\n[G]one [Am]two [G]three\n").song;
const noChords = parseSong("{title: T}\nplain words\n").song;

describe("SongDiagrams", () => {
  it("shows the strip with an expanded toggle and calls onToggle", () => {
    const onToggle = vi.fn();
    render(<SongDiagrams song={withChords} shown onToggle={onToggle} />);
    const toggle = screen.getByTestId("diagram-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveTextContent(STRINGS.diagramsHide);
    expect(toggle.getAttribute("aria-controls")).toBeTruthy();
    expect(screen.getByRole("heading")).toHaveTextContent(
      STRINGS.diagramsHeading,
    );
    expect(screen.getByTestId("song-diagrams")).toBeInTheDocument();
    expect(screen.getAllByText(/^(G|Am)$/u).length).toBeGreaterThan(0);
    fireEvent.click(toggle);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("hides the strip when collapsed", () => {
    render(<SongDiagrams song={withChords} shown={false} onToggle={vi.fn()} />);
    const toggle = screen.getByTestId("diagram-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveTextContent(STRINGS.diagramsShow);
    expect(screen.queryByTestId("song-diagrams")).toBeNull();
  });

  it("is chrome and localized in Hebrew", async () => {
    await i18n.changeLanguage("he");
    const { container } = render(
      <SongDiagrams song={withChords} shown onToggle={vi.fn()} />,
    );
    expect(container.querySelector("[data-ui-chrome]")).not.toBeNull();
    expect(screen.getByTestId("diagram-toggle")).toHaveTextContent(
      HE.diagramsHide,
    );
    expect(screen.getByRole("heading")).toHaveTextContent(HE.diagramsHeading);
  });

  it("renders nothing for a song without chords", () => {
    const { container } = render(
      <SongDiagrams song={noChords} shown onToggle={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
