import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { HE } from "./i18n/he";
import type { OllamaErrorKind } from "./ollama";
import { getSong, listSongs, searchSongs } from "./storage";
import type { Song, SongSummary } from "./storage";
import { STRINGS } from "./strings";

/** Scripted Ollama answers; plain functions, so no rejection is swallowed. */
const ollama = vi.hoisted(() => ({
  listFails: undefined as string | undefined,
  checkFails: undefined as string | undefined,
  calls: [] as string[],
}));

vi.mock("./ollama", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./ollama")>();
  const fail = (kind: string | undefined) => {
    if (kind !== undefined)
      throw new actual.OllamaFailure(kind as OllamaErrorKind, `mock ${kind}`);
  };
  return {
    ...actual,
    ollamaClient: {
      check: async () => {
        ollama.calls.push("check");
        fail(ollama.checkFails);
        return { version: "0.9.9-test" };
      },
      listModels: async () => {
        ollama.calls.push("list");
        fail(ollama.listFails);
        return [];
      },
      generate: async () => "",
      cancel: async () => undefined,
    },
  };
});
vi.mock("@tauri-apps/plugin-opener", () => ({
  openUrl: vi.fn(async () => undefined),
}));
vi.mock("./uiReady", () => ({ signalUiReady: vi.fn() }));
vi.mock("./updater", () => ({
  getAppVersion: vi.fn(async () => "1.0.0"),
  checkForUpdate: vi.fn(async () => null),
  restartApp: vi.fn(),
}));
vi.mock("./storage", () => ({
  listSongs: vi.fn(),
  getSong: vi.fn(),
  searchSongs: vi.fn(),
  saveSong: vi.fn(),
  deleteSong: vi.fn(),
  listSetlists: vi.fn(() => Promise.resolve([])),
  getSetlist: vi.fn(),
  createSetlist: vi.fn(),
  renameSetlist: vi.fn(),
  deleteSetlist: vi.fn(),
  duplicateSetlist: vi.fn(),
  addSetlistItems: vi.fn(),
  removeSetlistItem: vi.fn(),
  reorderSetlistItems: vi.fn(),
  updateSetlistItem: vi.fn(),
}));
vi.mock("./files", () => ({
  extractDocument: vi.fn(),
  pickDocumentFile: vi.fn(),
  pickSongFiles: vi.fn(),
  readTextFile: vi.fn(),
  saveExportDocx: vi.fn(),
}));

beforeEach(() => {
  window.localStorage.clear();
  ollama.listFails = undefined;
  ollama.checkFails = undefined;
  ollama.calls.length = 0;
  vi.mocked(openUrl).mockClear();
  vi.mocked(listSongs).mockResolvedValue([
    {
      id: "Alpha",
      title: "Alpha",
      artist: null,
      key: null,
      language: "en",
      updatedAt: "2026-01-01T00:00:00Z",
    } as SongSummary,
  ]);
  vi.mocked(getSong).mockImplementation((id) =>
    Promise.resolve({ id, chordpro: `{title: ${id}}\n[C]la` } as Song),
  );
  vi.mocked(searchSongs).mockResolvedValue([]);
});

async function renderApp() {
  render(<App />);
  await screen.findByTestId("song-index");
  await screen.findByTestId("song-title");
}

const byId = (id: string) => screen.getByTestId(id);
const click = (id: string) => fireEvent.click(byId(id));
/** Lets resolved and rejected mock promises reach the screen. */
const settle = () => act(async () => {});

describe("About credit", () => {
  it("shows the credit in English and Hebrew and opens the website once", async () => {
    await renderApp();
    click("about-open");
    expect(byId("about-developer").textContent).toBe(
      "Developed by King David Consulting LLC (kdcllc)",
    );
    fireEvent.keyDown(byId("about-dialog"), { key: "Escape" });

    click("locale-he");
    click("about-open");
    expect(byId("about-developer").textContent).toBe(HE.aboutDeveloper);
    expect(openUrl).not.toHaveBeenCalled();

    click("about-website");
    await settle();
    expect(vi.mocked(openUrl).mock.calls).toEqual([
      ["https://kdcllc.github.io/"],
    ]);
    expect(byId("about-dialog")).toBeInTheDocument();

    fireEvent.keyDown(byId("about-dialog"), { key: "Escape" });
    click("locale-en");
  });
});

describe("first-run tour", () => {
  beforeEach(() => {
    delete window.__SHIR_NO_TOUR__;
  });

  const openSettingsShortcut = () =>
    fireEvent.keyDown(document.body, { key: ",", ctrlKey: true });

  it("suppresses global shortcuts while open and restores them after", async () => {
    await renderApp();
    await screen.findByTestId("tour");

    openSettingsShortcut();
    expect(screen.queryByTestId("settings-view")).toBeNull();
    expect(byId("tab-songs")).toHaveAttribute("aria-current", "page");
    expect(byId("tour")).toBeInTheDocument();

    click("tour-skip");
    openSettingsShortcut();
    expect(byId("settings-view")).toBeInTheDocument();
    expect(byId("nav-settings")).toHaveAttribute("aria-current", "page");
  });

  it("closes on Escape from an app control outside the card", async () => {
    await renderApp();
    const tour = await screen.findByTestId("tour");
    const outside = byId("nav-help");
    outside.focus();
    expect(outside).toHaveFocus();
    expect(tour.contains(outside)).toBe(false);

    fireEvent.keyDown(outside, { key: "Escape" });
    expect(screen.queryByTestId("tour")).toBeNull();
  });
});

describe("Settings › AI", () => {
  const openAi = async () => {
    await renderApp();
    click("nav-settings");
    await settle();
    return within(byId("settings-ai"));
  };
  const testConnection = async (ai: Awaited<ReturnType<typeof openAi>>) => {
    fireEvent.click(
      ai.getByRole("button", { name: STRINGS.settingsTestConnection }),
    );
    await settle();
  };

  it("opens silently with an unreachable server and reports it on Test", async () => {
    ollama.listFails = "unreachable";
    ollama.checkFails = "unreachable";
    const ai = await openAi();
    // The mount load ran and failed; nothing is said about it.
    expect(ollama.calls).toContain("list");
    expect(ai.getByRole("status").textContent).toBe("");
    expect(ai.queryByRole("alert")).toBeNull();

    await testConnection(ai);
    expect(ai.getByRole("status").textContent).toBe(STRINGS.settingsNotRunning);
  });

  it("says the address is not an Ollama server on notOllama", async () => {
    ollama.listFails = "notOllama";
    ollama.checkFails = "notOllama";
    const ai = await openAi();
    await testConnection(ai);
    expect(ai.getByRole("status").textContent).toBe(STRINGS.settingsNotOllama);
  });
});

describe("AI import", () => {
  it("in attach mode with a model hints at needing text and offers no setup", async () => {
    window.localStorage.setItem(
      "shir.ai",
      JSON.stringify({
        baseUrl: "http://localhost:11434",
        model: "llama-test",
        timeoutSecs: 120,
      }),
    );
    await renderApp();
    click("ai-import");
    const dialog = within(byId("ai-import-dialog"));
    expect(byId("ai-source-attach")).toBeChecked();
    expect(dialog.getByText(STRINGS.localModelNeedsText)).toBeInTheDocument();
    expect(
      dialog.queryByRole("button", { name: STRINGS.localModelSetup }),
    ).toBeNull();
    expect(
      dialog.queryByRole("button", { name: STRINGS.localModelRun }),
    ).toBeNull();
  });
});
