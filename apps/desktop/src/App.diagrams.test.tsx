import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { DIAGRAM_PREFS_KEY } from "./diagramPrefs";
import { getSong, listSongs } from "./storage";
import type { Song, SongSummary } from "./storage";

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
  deleteSetlist: vi.fn(() => Promise.resolve()),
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

const SUMMARY = {
  id: "d1",
  title: "Diagram Song",
  artist: null,
  key: "G",
  language: "en",
  updatedAt: "2026-01-01T00:00:00Z",
} as SongSummary;

const STORED = {
  id: "d1",
  chordpro: "{title: Diagram Song}\n{key: G}\n[G]one [Am]two [G]three\n",
  createdAt: "",
  updatedAt: "",
} as unknown as Song;

async function renderApp() {
  const view = render(<App />);
  await screen.findByTestId("song-title");
  return view;
}

const captions = (): string[] =>
  Array.from(
    screen.getByTestId("song-diagrams").querySelectorAll("[data-diagram-card]"),
  ).map((c) => c.querySelector("bdi, text, figcaption")?.textContent ?? "");

describe("App chord diagrams (database mode)", () => {
  beforeEach(() => {
    vi.mocked(listSongs).mockResolvedValue([SUMMARY]);
    vi.mocked(getSong).mockResolvedValue(STORED);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("lists the distinct chords of the open song in the strip", async () => {
    await renderApp();
    const strip = screen.getByTestId("song-diagrams");
    expect(strip.querySelectorAll("[data-diagram-card]")).toHaveLength(2);
    expect(strip.textContent).toContain("G");
    expect(strip.textContent).toContain("Am");
  });

  it("updates the strip on transpose +2", async () => {
    await renderApp();
    const before = screen.getByTestId("song-diagrams").textContent;
    fireEvent.click(screen.getByTestId("transpose-up"));
    fireEvent.click(screen.getByTestId("transpose-up"));
    const after = screen.getByTestId("song-diagrams").textContent;
    expect(after).not.toBe(before);
    expect(after).toContain("A");
    expect(after).toContain("Bm");
  });

  it("shows capo shapes in the strip", async () => {
    await renderApp();
    fireEvent.change(screen.getByTestId("capo-select"), {
      target: { value: "2" },
    });
    const text = screen.getByTestId("song-diagrams").textContent ?? "";
    expect(text).toContain("F");
    expect(captions().length).toBeGreaterThan(0);
  });

  it("persists a hidden strip across remount", async () => {
    const first = await renderApp();
    const toggle = screen.getByTestId("diagram-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(toggle);
    expect(screen.queryByTestId("song-diagrams")).toBeNull();
    expect(window.localStorage.getItem(DIAGRAM_PREFS_KEY)).toBe(
      '{"strip":"hidden"}',
    );
    first.unmount();
    await renderApp();
    expect(screen.getByTestId("diagram-toggle")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.queryByTestId("song-diagrams")).toBeNull();
  });

  it("shows a popover on focus of a chord in the sheet", async () => {
    await renderApp();
    const song = document.querySelector("[data-song]") as HTMLElement;
    const chord = song.querySelector("[data-chord]") as HTMLElement;
    fireEvent.focus(chord);
    await waitFor(() =>
      expect(within(document.body).getByRole("tooltip")).toBeInTheDocument(),
    );
  });
});
