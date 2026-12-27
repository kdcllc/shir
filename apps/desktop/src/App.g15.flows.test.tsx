import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { listSongs, getSong, searchSongs } from "./storage";
import type { Song, SongSummary } from "./storage";
import { STRINGS } from "./strings";

vi.mock("./uiReady", () => ({ signalUiReady: vi.fn() }));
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

const SONGS = ["Alpha", "Beta"].map(
  (title) =>
    ({
      id: title,
      title,
      artist: null,
      key: null,
      language: "en",
      updatedAt: "2026-01-01T00:00:00Z",
    }) as SongSummary,
);

beforeEach(() => {
  vi.mocked(listSongs).mockReset().mockResolvedValue(SONGS);
  vi.mocked(getSong)
    .mockReset()
    .mockImplementation((id) =>
      Promise.resolve({ id, chordpro: `{title: ${id}}\n[C]la` } as Song),
    );
  vi.mocked(searchSongs).mockReset().mockResolvedValue([]);
});

async function renderApp() {
  render(<App />);
  await screen.findByTestId("song-index");
  await screen.findByTestId("song-title");
}

const byId = (id: string) => screen.getByTestId(id);
const click = (id: string) => fireEvent.click(byId(id));
const press = (
  key: string,
  init: object = {},
  target: Element = document.body,
) => fireEvent.keyDown(target, { key, ...init });
const current = (id: string) =>
  expect(byId(id)).toHaveAttribute("aria-current", "page");

/** Opens a new song and types in it, so the editor is dirty. */
function dirtyEditor() {
  click("new-song");
  fireEvent.click(byId("editor-tab-source"));
  fireEvent.change(
    byId("editor-source").querySelector("textarea") ?? byId("editor-source"),
    {
      target: { value: "[C]words" },
    },
  );
}

describe("rail navigation", () => {
  it("switches between the library, settings and help and marks the current item", async () => {
    await renderApp();
    current("tab-songs");
    click("nav-settings");
    current("nav-settings");
    expect(byId("settings-view")).toBeInTheDocument();
    // Present for printing, but not reachable on screen.
    expect(byId("song-pane")).toHaveAttribute("inert");
    expect(byId("song-pane")).toHaveAttribute("aria-hidden", "true");
    expect(within(byId("song-pane")).getByTestId("song-title")).toBeTruthy();
    expect(byId("song-pane")).not.toHaveAttribute("id");
    expect(screen.queryByTestId("search-input")).toBeNull();
    click("nav-help");
    current("nav-help");
    expect(byId("help-view")).toBeInTheDocument();
    expect(screen.queryByTestId("settings-view")).toBeNull();
    click("tab-setlists");
    current("tab-setlists");
    expect(byId("sidebar-panel-setlists")).toBeInTheDocument();
    click("tab-songs");
    expect(byId("song-pane")).not.toHaveAttribute("inert");
    expect(byId("song-pane")).not.toHaveAttribute("aria-hidden");
    expect(byId("song-title")).toHaveTextContent("Alpha");
  });

  it("asks before leaving a dirty editor and stays when kept", async () => {
    await renderApp();
    dirtyEditor();
    click("nav-settings");
    expect(screen.queryByTestId("settings-view")).toBeNull();
    click("confirm-keep");
    expect(byId("editor")).toBeInTheDocument();
    current("tab-songs");
    click("nav-settings");
    click("confirm-discard-yes");
    expect(byId("settings-view")).toBeInTheDocument();
    click("tab-songs");
    expect(screen.queryByTestId("editor")).toBeNull();
  });

  it("keeps a clean editor across a visit to Settings", async () => {
    await renderApp();
    click("new-song");
    click("nav-settings");
    expect(screen.queryByTestId("confirm-keep")).toBeNull();
    click("tab-songs");
    expect(byId("editor")).toBeInTheDocument();
  });

  it("offers a skip link to the main content and a back control from the pane", async () => {
    await renderApp();
    const root = byId("nav-rail").parentElement!.parentElement!;
    expect(screen.queryByRole("button", { name: STRINGS.navBack })).toBeNull();
    fireEvent.click(screen.getAllByTestId("song-item")[1]!);
    expect(root).toHaveAttribute("data-pane", "true");
    fireEvent.click(screen.getByRole("button", { name: STRINGS.navBack }));
    expect(root).toHaveAttribute("data-pane", "false");
    fireEvent.click(
      screen.getByRole("link", { name: STRINGS.navSkipToContent }),
    );
    expect(byId("song-pane")).toHaveFocus();
  });
});

describe("shortcuts", () => {
  it("/ and Ctrl+K focus and select the search box, from Settings too", async () => {
    await renderApp();
    press("/");
    expect(byId("search-input")).toHaveFocus();
    click("nav-settings");
    press("k", { ctrlKey: true });
    await waitFor(() => expect(byId("search-input")).toHaveFocus());
    current("tab-songs");
  });

  it("opens settings, help, the two libraries and the shortcut sheet", async () => {
    await renderApp();
    press(",", { ctrlKey: true });
    current("nav-settings");
    press("F1");
    current("nav-help");
    press("2", { altKey: true });
    current("tab-setlists");
    press("1", { altKey: true });
    current("tab-songs");
    press("?");
    expect(byId("shortcut-sheet")).toBeInTheDocument();
    // Ignored while a modal dialog is open.
    press("F1");
    current("tab-songs");
    click("shortcut-close");
    expect(screen.queryByTestId("shortcut-sheet")).toBeNull();
  });

  it("moves focus into the view a shortcut switches to", async () => {
    await renderApp();
    press(",", { ctrlKey: true });
    const heading = screen.getByRole("heading", {
      level: 1,
      name: STRINGS.settingsTitle,
    });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(heading).toHaveAttribute("tabindex", "-1");
    press("F1");
    await waitFor(() => expect(byId("help-search")).toHaveFocus());
    press("2", { altKey: true });
    await waitFor(() => expect(byId("setlist-name-input")).toHaveFocus());
    press("1", { altKey: true });
    await waitFor(() => expect(byId("search-input")).toHaveFocus());
  });

  it("focuses the view after a shortcut's discard question", async () => {
    await renderApp();
    dirtyEditor();
    press("F1");
    click("confirm-discard-yes");
    await waitFor(() => expect(byId("help-search")).toHaveFocus());
  });

  it("leaves focus on the rail button that was clicked", async () => {
    await renderApp();
    for (const id of [
      "nav-settings",
      "nav-help",
      "tab-setlists",
      "tab-songs",
    ]) {
      byId(id).focus();
      click(id);
      await act(async () => {});
      expect(byId(id)).toHaveFocus();
    }
  });

  it("leaves single keys to text fields", async () => {
    await renderApp();
    press("?", {}, byId("search-input"));
    expect(screen.queryByTestId("shortcut-sheet")).toBeNull();
  });
});

describe("first-run tour", () => {
  beforeEach(() => {
    delete window.__SHIR_NO_TOUR__;
  });

  it("opens once, stores tourDone on skip and replays from Help", async () => {
    await renderApp();
    await screen.findByTestId("tour");
    click("tour-skip");
    expect(screen.queryByTestId("tour")).toBeNull();
    expect(window.localStorage.getItem("shir.help")).toBe('{"tourDone":true}');
    click("nav-help");
    click("help-start-tour");
    expect(byId("tour")).toBeInTheDocument();
    current("tab-songs");
  });

  it("stays closed once done", async () => {
    window.localStorage.setItem("shir.help", '{"tourDone":true}');
    await renderApp();
    await act(async () => {});
    expect(screen.queryByTestId("tour")).toBeNull();
  });

  it("is suppressed by __SHIR_NO_TOUR__", async () => {
    window.__SHIR_NO_TOUR__ = true;
    await renderApp();
    await act(async () => {});
    expect(screen.queryByTestId("tour")).toBeNull();
    expect(window.localStorage.getItem("shir.help")).toBeNull();
  });
});

describe("Settings and the AI dialog", () => {
  it("opens Settings at the AI section from the dialog", async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    await renderApp();
    click("ai-import");
    fireEvent.click(
      within(byId("ai-import-dialog")).getByRole("button", {
        name: STRINGS.localModelSetup,
      }),
    );
    expect(screen.queryByTestId("ai-import-dialog")).toBeNull();
    expect(byId("settings-ai")).toBeInTheDocument();
    expect(scroll.mock.contexts).toContain(byId("settings-ai"));
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });

  it("binds the chord diagram default to the stored preference", async () => {
    await renderApp();
    click("nav-settings");
    const box = within(byId("settings-display")).getByRole("checkbox");
    expect(box).toBeChecked();
    fireEvent.click(box);
    expect(window.localStorage.getItem("shir.diagrams")).toBe(
      '{"strip":"hidden"}',
    );
  });

  it("opens the About dialog from Settings", async () => {
    await renderApp();
    click("nav-settings");
    fireEvent.click(
      within(byId("settings-about")).getByRole("button", {
        name: STRINGS.settingsOpenAbout,
      }),
    );
    expect(await screen.findByTestId("about-dialog")).toBeInTheDocument();
  });
});

describe("library column", () => {
  const count = () =>
    document.querySelector('[aria-live="polite"][class*="count"]')!;

  it("counts the listed songs and the search results", async () => {
    await renderApp();
    expect(count().textContent).toBe("2 songs");
    fireEvent.change(byId("search-input"), { target: { value: "zzz" } });
    await screen.findByTestId("search-empty");
    expect(count().textContent).toBe("0 songs");
  });

  it("echoes the query in the empty state and clears it", async () => {
    await renderApp();
    fireEvent.change(byId("search-input"), { target: { value: "zzz" } });
    const empty = await screen.findByTestId("search-empty");
    expect(empty).toHaveTextContent("zzz");
    fireEvent.click(
      within(empty).getByRole("button", { name: STRINGS.emptyClearSearch }),
    );
    expect(byId("search-input")).toHaveValue("");
    expect(byId("search-input")).toHaveFocus();
    expect(byId("song-index")).toBeInTheDocument();
  });

  it("explains an empty language filter", async () => {
    await renderApp();
    click("library-filter-he");
    expect(byId("filter-empty")).toHaveTextContent(STRINGS.emptyFilterHint);
    expect(count().textContent).toBe("0 songs");
  });

  it("offers New song and Open files in an empty library", async () => {
    vi.mocked(listSongs).mockResolvedValue([]);
    render(<App />);
    const hint = await screen.findByText(STRINGS.emptyLibraryHint);
    const actions = within(hint.parentElement!);
    expect(
      actions.getByRole("button", { name: STRINGS.openFiles }),
    ).toBeInTheDocument();
    fireEvent.click(actions.getByRole("button", { name: STRINGS.newSong }));
    expect(byId("editor")).toBeInTheDocument();
  });

  it("has hint buttons for search and filters", async () => {
    await renderApp();
    for (const name of [STRINGS.hintSearch, STRINGS.hintFilters])
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
  });
});
