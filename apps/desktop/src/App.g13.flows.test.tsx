import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { DIAGRAM_PREFS_KEY } from "./diagramPrefs";
import { getSong, listSongs } from "./storage";
import type { Song, SongSummary } from "./storage";
import { checkForUpdate, restartApp } from "./updater";
import { UPDATE_PREFS_KEY } from "./updatePrefs";
import { resetStartupCheck } from "./useUpdates";

const printed = vi.hoisted(
  () =>
    [] as {
      diagrams: boolean;
      printStrips: number;
      cards: number;
      chrome: number;
    }[],
);
const install = vi.hoisted(() => vi.fn(async () => undefined));

vi.mock("./uiReady", () => ({ signalUiReady: vi.fn() }));
vi.mock("./updater", () => ({
  getAppVersion: vi.fn(async () => "1.2.3"),
  checkForUpdate: vi.fn(async () => ({
    version: "9.9.9",
    notes: null,
    date: null,
    install,
  })),
  restartApp: vi.fn(async () => undefined),
}));
vi.mock("./export", async (importActual) => {
  const actual = await importActual<typeof import("./export")>();
  return {
    ...actual,
    printExport: vi.fn(
      async (
        doc: Parameters<typeof actual.printExport>[0],
        opts: Parameters<typeof actual.printExport>[1],
      ) => {
        const { container } = render(
          <actual.PrintDocument
            doc={doc}
            cover={opts.cover}
            labels={opts.labels}
            meta={opts.meta}
            diagrams={opts.diagrams}
            diagramNone={opts.diagramNone}
          />,
        );
        printed.push({
          diagrams: opts.diagrams,
          printStrips: container.querySelectorAll(
            '[data-diagram-strip="print"]',
          ).length,
          cards: container.querySelectorAll("[data-diagram-card]").length,
          chrome: container.querySelectorAll(
            '[data-diagram-strip="print"][data-ui-chrome]',
          ).length,
        });
      },
    ),
  };
});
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
  id: "f1",
  title: "Flow Song",
  artist: null,
  key: "G",
  language: "en",
  updatedAt: "2026-01-01T00:00:00Z",
} as SongSummary;
const STORED = {
  id: "f1",
  chordpro: "{title: Flow Song}\n{key: G}\n[G]one [Am]two [G]three\n",
  createdAt: "",
  updatedAt: "",
} as unknown as Song;

beforeEach(() => {
  window.localStorage.clear();
  printed.length = 0;
  resetStartupCheck();
  vi.mocked(listSongs).mockResolvedValue([SUMMARY]);
  vi.mocked(getSong).mockResolvedValue(STORED);
  vi.mocked(checkForUpdate).mockClear();
  vi.mocked(restartApp).mockClear();
  install.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const open = async () => {
  render(<App />);
  await screen.findByTestId("song-title");
};
const stripText = (): string =>
  screen.getByTestId("song-diagrams").textContent ?? "";

describe("g13 flows: diagrams and print", () => {
  it("transposing updates the strip, and print carries the strip state", async () => {
    await open();
    const before = stripText();
    expect(
      screen
        .getByTestId("song-diagrams")
        .querySelectorAll("[data-diagram-card]"),
    ).toHaveLength(2);
    fireEvent.click(screen.getByTestId("transpose-up"));
    fireEvent.click(screen.getByTestId("transpose-up"));
    expect(stripText()).not.toBe(before);
    expect(stripText()).toContain("Bm");

    fireEvent.click(screen.getByTestId("song-print"));
    await vi.waitFor(() => expect(printed).toHaveLength(1));
    expect(printed[0]).toMatchObject({
      diagrams: true,
      printStrips: 1,
      chrome: 0,
    });
    expect(printed[0]?.cards).toBe(2);
  });

  it("hiding the strip prints without diagrams", async () => {
    await open();
    fireEvent.click(screen.getByTestId("diagram-toggle"));
    expect(screen.queryByTestId("song-diagrams")).toBeNull();
    expect(window.localStorage.getItem(DIAGRAM_PREFS_KEY)).toBe(
      '{"strip":"hidden"}',
    );
    fireEvent.click(screen.getByTestId("song-print"));
    await vi.waitFor(() => expect(printed).toHaveLength(1));
    expect(printed[0]).toMatchObject({
      diagrams: false,
      printStrips: 0,
      cards: 0,
    });
  });
});

describe("g13 flows: updates", () => {
  it("startup check -> banner -> About with version -> Install restarts", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open();
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(checkForUpdate).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("update-banner")).toHaveTextContent("9.9.9");
    fireEvent.click(screen.getByTestId("update-banner-view"));
    const dialog = screen.getByTestId("about-dialog");
    await vi.waitFor(() =>
      expect(screen.getByTestId("about-version")).toHaveTextContent("1.2.3"),
    );
    expect(dialog).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("about-install"));
    await vi.waitFor(() => expect(restartApp).toHaveBeenCalledTimes(1));
    expect(install).toHaveBeenCalledTimes(1);
  });

  it("auto-check off: no startup check, also after a remount", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    window.localStorage.setItem(UPDATE_PREFS_KEY, '{"autoCheck":false}');
    const first = render(<App />);
    await screen.findByTestId("song-title");
    await act(() => vi.advanceTimersByTimeAsync(6000));
    first.unmount();
    resetStartupCheck();
    render(<App />);
    await screen.findByTestId("song-title");
    await act(() => vi.advanceTimersByTimeAsync(6000));
    expect(checkForUpdate).not.toHaveBeenCalled();
    expect(screen.queryByTestId("update-banner")).toBeNull();
  });
});
