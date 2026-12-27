import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { listSongs } from "./storage";
import { resetStartupCheck } from "./useUpdates";

vi.mock("./uiReady", () => ({ signalUiReady: vi.fn() }));
vi.mock("./updater", () => ({
  getAppVersion: vi.fn(async () => "1.0.0"),
  checkForUpdate: vi.fn(async () => ({
    version: "3.0.0",
    notes: null,
    date: null,
    install: vi.fn(),
  })),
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

beforeEach(() => {
  resetStartupCheck();
  vi.mocked(listSongs).mockResolvedValue([]);
});
afterEach(() => vi.useRealTimers());

describe("App About and updates", () => {
  it("opens the About dialog from the sidebar button and returns focus", async () => {
    render(<App />);
    const trigger = await screen.findByTestId("about-open");
    expect(trigger).toHaveAttribute("data-ui-chrome");
    trigger.focus();
    fireEvent.click(trigger);
    expect(await screen.findByTestId("about-dialog")).toBeInTheDocument();
    expect(screen.getByTestId("about-developer")).toBeVisible();
    expect(screen.getByTestId("about-developer")).toHaveTextContent(
      "Developed by King David Consulting LLC (kdcllc)",
    );
    expect(screen.getByTestId("about-website")).toBeVisible();
    fireEvent.keyDown(screen.getByTestId("about-dialog"), { key: "Escape" });
    expect(screen.queryByTestId("about-dialog")).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("shows the startup banner, whose View button opens the dialog", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<App />);
    await screen.findByTestId("about-open");
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(screen.getByTestId("update-banner")).toHaveTextContent("3.0.0");
    fireEvent.click(screen.getByTestId("update-banner-view"));
    expect(screen.getByTestId("about-dialog")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("about-close"));
    fireEvent.click(screen.getByTestId("update-banner-dismiss"));
    expect(screen.queryByTestId("update-banner")).toBeNull();
  });
});
