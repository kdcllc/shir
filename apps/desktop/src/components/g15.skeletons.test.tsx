import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { i18n } from "../i18n";
import { SHORTCUTS } from "../shortcuts";
import { GuidedTour } from "./GuidedTour";
import { HelpView } from "./HelpView";
import { NavRail } from "./NavRail";
import { SettingsView, type SettingsViewProps } from "./SettingsView";
import { ShortcutSheet } from "./ShortcutSheet";

const settings: SettingsViewProps = {
  updates: {
    state: { kind: "idle" },
    startupFound: false,
    check: vi.fn(),
    install: vi.fn(),
  },
  onOpenAbout: vi.fn(),
  diagramsDefault: true,
  onDiagramsDefaultChange: vi.fn(),
  ollama: { listModels: vi.fn(), check: vi.fn() },
};

const CASES: [string, () => ReactElement, string[]][] = [
  [
    "NavRail",
    () => <NavRail current="songs" onNavigate={vi.fn()} setlistsEnabled />,
    ["nav-rail", "tab-songs", "tab-setlists", "nav-settings", "nav-help"],
  ],
  [
    "SettingsView",
    () => <SettingsView {...settings} />,
    [
      "settings-view",
      "settings-general",
      "settings-display",
      "settings-ai",
      "settings-updates",
      "settings-about",
    ],
  ],
  [
    "HelpView",
    () => <HelpView onStartTour={vi.fn()} />,
    [
      "help-view",
      "help-search",
      "help-topic",
      "help-article",
      "help-start-tour",
    ],
  ],
  [
    "GuidedTour",
    () => <GuidedTour open onClose={vi.fn()} />,
    ["tour", "tour-next", "tour-back", "tour-skip"],
  ],
  [
    "ShortcutSheet",
    () => <ShortcutSheet onClose={vi.fn()} />,
    ["shortcut-sheet", "shortcut-close"],
  ],
];

describe.each(["en", "he"])("g15 skeletons (%s)", (locale) => {
  it.each(CASES)("%s renders its test ids", async (_name, element, ids) => {
    await i18n.changeLanguage(locale);
    render(element());
    for (const id of ids)
      expect(screen.getAllByTestId(id).length).toBeGreaterThan(0);
  });
});

describe("g15 skeleton behaviour", () => {
  it("NavRail marks only the current item, navigates and disables setlists", () => {
    const onNavigate = vi.fn();
    render(
      <NavRail
        current="settings"
        onNavigate={onNavigate}
        setlistsEnabled={false}
      />,
    );
    expect(screen.getByTestId("nav-settings")).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByTestId("tab-songs")).not.toHaveAttribute("aria-current");
    expect(screen.getByTestId("tab-setlists")).toBeDisabled();
    expect(screen.getByRole("navigation")).toHaveAccessibleName();
    expect(
      screen.getByTestId("nav-rail").lastElementChild,
    ).toBeEmptyDOMElement();
    fireEvent.click(screen.getByTestId("nav-help"));
    expect(onNavigate).toHaveBeenCalledWith("help");
  });

  it("ShortcutSheet renders one row per shortcut", () => {
    render(<ShortcutSheet onClose={vi.fn()} />);
    expect(screen.getAllByRole("term")).toHaveLength(SHORTCUTS.length);
  });

  it("GuidedTour reports done on the last step and false on skip", () => {
    const onClose = vi.fn();
    render(<GuidedTour open onClose={onClose} />);
    fireEvent.click(screen.getByTestId("tour-skip"));
    expect(onClose).toHaveBeenLastCalledWith(false);
    for (let i = 0; i < 5; i++)
      fireEvent.click(screen.getByTestId("tour-next"));
    expect(onClose).toHaveBeenLastCalledWith(true);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
