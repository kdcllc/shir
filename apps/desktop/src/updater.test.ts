import { beforeEach, describe, expect, it, vi } from "vitest";

const { check, relaunch, getVersion } = vi.hoisted(() => ({
  check: vi.fn(),
  relaunch: vi.fn(),
  getVersion: vi.fn(),
}));
vi.mock("@tauri-apps/plugin-updater", () => ({ check }));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch }));
vi.mock("@tauri-apps/api/app", () => ({ getVersion }));

import { checkForUpdate, getAppVersion, restartApp } from "./updater";

beforeEach(() => vi.resetAllMocks());

describe("updater", () => {
  it("reads the app version and relaunches", async () => {
    getVersion.mockResolvedValue("1.2.3");
    relaunch.mockResolvedValue(undefined);
    expect(await getAppVersion()).toBe("1.2.3");
    await restartApp();
    expect(relaunch).toHaveBeenCalledOnce();
  });

  it("returns null when no update is available", async () => {
    check.mockResolvedValue(null);
    expect(await checkForUpdate()).toBeNull();
  });

  it("maps an update and reports download progress", async () => {
    const downloadAndInstall = vi.fn(
      async (cb: (e: unknown) => void): Promise<void> => {
        cb({ event: "Started", data: { contentLength: 100 } });
        cb({ event: "Progress", data: { chunkLength: 40 } });
        cb({ event: "Progress", data: { chunkLength: 10 } });
        cb({ event: "Finished" });
      },
    );
    check.mockResolvedValue({
      version: "2.0.0",
      body: "Notes",
      date: "2026-01-01",
      downloadAndInstall,
    });
    const update = await checkForUpdate();
    expect(update).toMatchObject({
      version: "2.0.0",
      notes: "Notes",
      date: "2026-01-01",
    });
    const seen: unknown[] = [];
    await update!.install((p) => seen.push(p));
    expect(seen).toEqual([
      { downloaded: 0, total: 100 },
      { downloaded: 40, total: 100 },
      { downloaded: 50, total: 100 },
      { downloaded: 50, total: 100 },
    ]);
  });

  it("maps missing notes and date to null", async () => {
    check.mockResolvedValue({ version: "2.0.0", downloadAndInstall: vi.fn() });
    expect(await checkForUpdate()).toMatchObject({ notes: null, date: null });
  });

  it("propagates errors unchanged", async () => {
    const boom = new Error("boom");
    check.mockRejectedValue(boom);
    await expect(checkForUpdate()).rejects.toBe(boom);
    getVersion.mockRejectedValue(boom);
    await expect(getAppVersion()).rejects.toBe(boom);
    relaunch.mockRejectedValue(boom);
    await expect(restartApp()).rejects.toBe(boom);
  });
});
