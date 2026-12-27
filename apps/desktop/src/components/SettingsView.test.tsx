import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { i18n } from "../i18n";
import { LOCALE_STORAGE_KEY } from "../i18n/locale";
import { readSettingsPrefs } from "../settingsPrefs";
import { STRINGS } from "../strings";
import { readUpdatePrefs } from "../updatePrefs";
import type { UpdateState } from "../useUpdates";
import { SettingsView } from "./SettingsView";

vi.mock("../updater", () => ({ getAppVersion: async () => "1.2.3" }));

function setup(state: UpdateState = { kind: "idle" }) {
  const props = {
    updates: {
      state,
      startupFound: false,
      check: vi.fn(async () => {}),
      install: vi.fn(async () => {}),
    },
    onOpenAbout: vi.fn(),
    diagramsDefault: true,
    onDiagramsDefaultChange: vi.fn(),
    ollama: {
      check: vi.fn(async () => ({ version: "1" })),
      listModels: vi.fn(async () => []),
    },
  };
  render(<SettingsView {...props} />);
  return props;
}

const radio = (name: string) => screen.getByRole("radio", { name });
const button = (name: string) => screen.getByRole("button", { name });
const box = (name: string) => screen.getByRole("checkbox", { name });

describe("SettingsView", () => {
  it("links each section from the in-page navigation", () => {
    setup();
    const hrefs = screen
      .getAllByRole("link")
      .map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(
      ["general", "display", "ai", "updates", "about"].map(
        (s) => `#settings-${s}`,
      ),
    );
    expect(
      screen.getByRole("region", { name: STRINGS.settingsAi }),
    ).toHaveAttribute("id", "settings-ai");
  });

  it("applies and stores theme and font size", () => {
    setup();
    fireEvent.click(radio(STRINGS.settingsThemeDark));
    expect(readSettingsPrefs().theme).toBe("dark");
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    fireEvent.click(radio(STRINGS.settingsFontLarger));
    expect(readSettingsPrefs()).toEqual({ theme: "dark", fontScale: 130 });
    expect(
      document.documentElement.style.getPropertyValue("--app-font-scale"),
    ).toBe("1.3");
  });

  it("switches the language", () => {
    setup();
    fireEvent.click(radio("עברית"));
    expect(i18n.language).toBe("he");
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("he");
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });

  it("reports the diagrams default", () => {
    const props = setup();
    fireEvent.click(box(STRINGS.settingsDiagramsDefault));
    expect(props.onDiagramsDefaultChange).toHaveBeenCalledWith(false);
  });

  it("stores the update toggle and checks now", () => {
    const props = setup();
    fireEvent.click(box(STRINGS.updatesAutoCheck));
    expect(readUpdatePrefs().autoCheck).toBe(false);
    fireEvent.click(button(STRINGS.settingsCheckNow));
    expect(props.updates.check).toHaveBeenCalledOnce();
    expect(
      screen.queryByRole("button", { name: STRINGS.updatesInstall }),
    ).toBeNull();
  });

  it("installs an available update", () => {
    const props = setup({ kind: "available", version: "9.0.0", notes: null });
    expect(screen.getByText(/9\.0\.0/)).toBeInTheDocument();
    fireEvent.click(button(STRINGS.updatesInstall));
    expect(props.updates.install).toHaveBeenCalledOnce();
  });

  it("shows the version and privacy note and opens About", async () => {
    const props = setup();
    expect(await screen.findByText(/1\.2\.3/)).toBeInTheDocument();
    expect(screen.getByText(STRINGS.settingsAiPrivacy)).toBeInTheDocument();
    fireEvent.click(button(STRINGS.settingsOpenAbout));
    expect(props.onOpenAbout).toHaveBeenCalledOnce();
  });
});
