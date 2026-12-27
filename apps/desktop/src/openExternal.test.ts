import { openUrl } from "@tauri-apps/plugin-opener";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { KDCLLC_URL, openExternal } from "./openExternal";

vi.mock("@tauri-apps/plugin-opener", () => ({
  openUrl: vi.fn(async () => undefined),
}));

beforeEach(() => vi.mocked(openUrl).mockClear());

describe("openExternal", () => {
  it.each([KDCLLC_URL, "https://kdcllc.github.io/shir/?a=1"])(
    "opens %s",
    async (url) => {
      await openExternal(url);
      expect(openUrl).toHaveBeenCalledExactlyOnceWith(url);
    },
  );

  it.each([
    "http://kdcllc.github.io/",
    "https://kdcllc.github.io.evil.example/",
    "https://kdcllc.github.io@evil.example/",
    "https://kdcllc.github.io:8443/",
    "https://example.com/",
    "file:///etc/passwd",
    "not a url",
  ])("rejects %s without opening it", async (url) => {
    await expect(openExternal(url)).rejects.toThrow();
    expect(openUrl).not.toHaveBeenCalled();
  });
});
