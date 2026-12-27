import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { STRINGS } from "../strings";
import { NavRail, SIDEBAR_PANEL_IDS, SIDEBAR_TAB_IDS } from "./NavRail";
import type { NavView } from "./NavRail";

function setup(current: NavView = "songs", setlistsEnabled = true) {
  const onNavigate = vi.fn();
  render(
    <NavRail
      current={current}
      onNavigate={onNavigate}
      setlistsEnabled={setlistsEnabled}
      footer={<button type="button">footer</button>}
    />,
  );
  return onNavigate;
}

const IDS = ["tab-songs", "tab-setlists", "nav-settings", "nav-help"];
const item = (i: number) => screen.getByTestId(IDS[i]!);
const key = (from: number, k: string) =>
  fireEvent.keyDown(item(from), { key: k });

describe("NavRail", () => {
  it("is a labelled print-hidden nav with four labelled items", () => {
    setup();
    expect(screen.getByTestId("nav-rail")).toHaveAttribute("data-ui-chrome");
    expect(
      screen.getByRole("navigation", { name: STRINGS.navLabel }),
    ).toBeInTheDocument();
    expect(IDS.map((_, i) => item(i).textContent)).toEqual([
      STRINGS.navSongs,
      STRINGS.navSetlists,
      STRINGS.navSettings,
      STRINGS.navHelp,
    ]);
  });

  it("marks only the current item with aria-current=page", () => {
    setup("settings");
    expect(IDS.map((_, i) => item(i).getAttribute("aria-current"))).toEqual([
      null,
      null,
      "page",
      null,
    ]);
  });

  it("keeps the ids that the library panels are labelled by", () => {
    setup();
    expect(item(0)).toHaveAttribute("id", SIDEBAR_TAB_IDS.songs);
    expect(item(1)).toHaveAttribute("id", SIDEBAR_TAB_IDS.setlists);
    expect(SIDEBAR_PANEL_IDS).toEqual({
      songs: "sidebar-panel-songs",
      setlists: "sidebar-panel-setlists",
    });
  });

  it("navigates on click and renders the footer outside the nav", () => {
    const onNavigate = setup();
    fireEvent.click(item(3));
    expect(onNavigate).toHaveBeenCalledExactlyOnceWith("help");
    expect(screen.getByRole("navigation")).not.toContainElement(
      screen.getByText("footer"),
    );
  });

  it("moves focus with Up, Down, Home and End without navigating", () => {
    const onNavigate = setup();
    key(0, "ArrowDown");
    expect(item(1)).toHaveFocus();
    key(1, "ArrowUp");
    expect(item(0)).toHaveFocus();
    key(0, "ArrowUp");
    expect(item(3)).toHaveFocus();
    key(3, "ArrowDown");
    expect(item(0)).toHaveFocus();
    key(0, "End");
    expect(item(3)).toHaveFocus();
    key(3, "Home");
    expect(item(0)).toHaveFocus();
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("disables Setlists and skips it with the arrows", () => {
    setup("songs", false);
    expect(item(1)).toBeDisabled();
    key(0, "ArrowDown");
    expect(item(2)).toHaveFocus();
  });
});
