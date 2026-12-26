import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { storeUpdatePrefs } from "./updatePrefs";
import { resetStartupCheck, startupDelayMs, useUpdates } from "./useUpdates";
import type { UpdaterApi } from "./useUpdates";

function fake(update: unknown = null) {
  const install = vi.fn(
    async (...args: ((p: unknown) => void)[]): Promise<void> => void args,
  );
  const api = {
    checkForUpdate: vi.fn(async () =>
      update === null
        ? null
        : { version: "2.0.0", notes: "n", date: null, install },
    ),
    restartApp: vi.fn(async () => undefined),
  };
  return { api: api as unknown as UpdaterApi, spies: api, install };
}

const webdriver = (v: boolean | undefined) =>
  Object.defineProperty(navigator, "webdriver", {
    value: v,
    configurable: true,
  });

beforeEach(() => {
  vi.useFakeTimers();
  resetStartupCheck();
  webdriver(undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("useUpdates startup check", () => {
  it("runs once, 5000 ms after mount", async () => {
    const { api, spies } = fake({});
    const { result, rerender } = renderHook(() => useUpdates(api));
    await act(() => vi.advanceTimersByTimeAsync(4999));
    expect(spies.checkForUpdate).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(spies.checkForUpdate).toHaveBeenCalledOnce();
    expect(result.current.state).toMatchObject({ kind: "available" });
    expect(result.current.startupFound).toBe(true);
    rerender();
    await act(() => vi.advanceTimersByTimeAsync(10000));
    expect(spies.checkForUpdate).toHaveBeenCalledOnce();
  });

  it.each([
    ["absent", undefined, 5000],
    ["negative", -1, 5000],
    ["NaN", Number.NaN, 5000],
    ["a string", "10", 5000],
    ["longer than the default", 60_000, 5000],
    ["zero", 0, 0],
    ["shorter", 100, 100],
  ])("startup delay override: %s", async (_name, value, delay) => {
    vi.stubGlobal("__SHIR_STARTUP_DELAY_MS__", value);
    expect(startupDelayMs()).toBe(delay);
    const { api, spies } = fake({});
    renderHook(() => useUpdates(api));
    if (delay > 0) {
      await act(() => vi.advanceTimersByTimeAsync(delay - 1));
      expect(spies.checkForUpdate).not.toHaveBeenCalled();
    }
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(spies.checkForUpdate).toHaveBeenCalledOnce();
    expect(spies.restartApp).not.toHaveBeenCalled();
  });

  it("is skipped when autoCheck is off", async () => {
    storeUpdatePrefs(window.localStorage, { autoCheck: false });
    const { api, spies } = fake({});
    renderHook(() => useUpdates(api));
    await act(() => vi.advanceTimersByTimeAsync(6000));
    expect(spies.checkForUpdate).not.toHaveBeenCalled();
  });

  it("is skipped under WebDriver", async () => {
    webdriver(true);
    const { api, spies } = fake({});
    renderHook(() => useUpdates(api));
    await act(() => vi.advanceTimersByTimeAsync(6000));
    expect(spies.checkForUpdate).not.toHaveBeenCalled();
  });

  it("returns to idle and logs on a silent error", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { api, spies } = fake();
    spies.checkForUpdate.mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useUpdates(api));
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(result.current.state).toEqual({ kind: "idle" });
    expect(log).toHaveBeenCalled();
  });
});

describe("useUpdates actions", () => {
  it("shows a manual check error", async () => {
    const { api, spies } = fake();
    spies.checkForUpdate.mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useUpdates(api));
    await act(() => result.current.check());
    expect(result.current.state).toEqual({
      kind: "error",
      during: "check",
      detail: "offline",
    });
  });

  it("reports up to date", async () => {
    const { api } = fake();
    const { result } = renderHook(() => useUpdates(api));
    await act(() => result.current.check());
    expect(result.current.state).toEqual({ kind: "upToDate" });
  });

  it("ignores a check while one runs", async () => {
    const { api, spies } = fake();
    let release = () => {};
    spies.checkForUpdate.mockImplementation(
      () => new Promise((r) => (release = () => r(null))),
    );
    const { result } = renderHook(() => useUpdates(api));
    let first!: Promise<void>;
    act(() => {
      first = result.current.check();
    });
    await act(() => result.current.check());
    expect(spies.checkForUpdate).toHaveBeenCalledOnce();
    release();
    await act(() => first);
  });

  it("installs, then restarts", async () => {
    const { api, spies, install } = fake({});
    install.mockImplementation(async (cb) => cb({ downloaded: 5, total: 10 }));
    const { result } = renderHook(() => useUpdates(api));
    await act(() => result.current.check());
    await act(() => result.current.install());
    expect(install).toHaveBeenCalled();
    expect(spies.restartApp).toHaveBeenCalledOnce();
    expect(result.current.state).toEqual({ kind: "installing" });
  });

  it("reports an install error and does not restart", async () => {
    const { api, spies, install } = fake({});
    install.mockRejectedValue(new Error("disk"));
    const { result } = renderHook(() => useUpdates(api));
    await act(() => result.current.check());
    await act(() => result.current.install());
    expect(result.current.state).toEqual({
      kind: "error",
      during: "install",
      detail: "disk",
    });
    expect(spies.restartApp).not.toHaveBeenCalled();
  });
});
