import { afterEach, describe, expect, it, vi } from "vitest";
import {
  detectPlatform,
  fetchLatestRelease,
  parseAsset,
  pickDownload,
} from "./downloads";
import { resolve } from "node:path";

const planPath = resolve(
  import.meta.dirname,
  "../../../../scripts/release/release-plan.mjs",
);
const { TARGETS, assetName } = (await import(/* @vite-ignore */ planPath)) as {
  TARGETS: readonly { id: string }[];
  assetName: (id: string, version: string) => string;
};

const V = "1.2.3";
const names: Record<string, [string, string]> = {
  "windows-x64": ["windows", "x64"],
  "windows-arm64": ["windows", "arm64"],
  "linux-x86_64": ["linux", "x64"],
  "linux-aarch64": ["linux", "arm64"],
  "macos-universal": ["macos", "universal"],
};

describe("parseAsset", () => {
  it("matches every release-plan target name", () => {
    for (const t of TARGETS) {
      const parsed = parseAsset(assetName(t.id, V));
      expect(parsed, t.id).not.toBeNull();
      expect([parsed?.os, parsed?.arch]).toEqual(names[t.id]);
      expect(parsed?.version).toBe(V);
    }
  });

  it("ignores signatures, updater files and checksums", () => {
    for (const n of [
      `Shir_${V}_windows_x64-setup.exe.sig`,
      `Shir_${V}_macos_universal.app.tar.gz`,
      `Shir_${V}_macos_universal.dmg.sig`,
      "latest.json",
      "SHA256SUMS.txt",
      "SHA256SUMS.txt.asc",
      `Shir_${V}_linux_x86_64.AppImage.sig`,
    ]) {
      expect(parseAsset(n), n).toBeNull();
    }
  });
});

const UA = {
  win: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130",
  winArm: "Mozilla/5.0 (Windows NT 10.0; ARM64) Chrome/130",
  mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605",
  lin: "Mozilla/5.0 (X11; Linux x86_64) Firefox/130",
  linArm: "Mozilla/5.0 (X11; Linux aarch64) Firefox/130",
};

describe("detectPlatform", () => {
  it("reads the user agent string", async () => {
    expect(await detectPlatform({ userAgent: UA.win })).toEqual({
      os: "windows",
      arch: "x64",
    });
    expect(await detectPlatform({ userAgent: UA.winArm })).toEqual({
      os: "windows",
      arch: "arm64",
    });
    expect((await detectPlatform({ userAgent: UA.mac })).os).toBe("macos");
    expect(await detectPlatform({ userAgent: UA.lin })).toEqual({
      os: "linux",
      arch: "x64",
    });
    expect(await detectPlatform({ userAgent: UA.linArm })).toEqual({
      os: "linux",
      arch: "arm64",
    });
    expect(await detectPlatform({})).toEqual({
      os: "unknown",
      arch: "unknown",
    });
  });

  it("prefers high-entropy client hints", async () => {
    const getHighEntropyValues = vi.fn().mockResolvedValue({
      architecture: "arm",
      bitness: "64",
      platform: "Windows",
    });
    const p = await detectPlatform({
      userAgent: UA.win,
      userAgentData: { getHighEntropyValues },
    });
    expect(p).toEqual({ os: "windows", arch: "arm64" });
    expect(getHighEntropyValues).toHaveBeenCalledWith([
      "architecture",
      "bitness",
      "platform",
    ]);
  });

  it("falls back to the UA when client hints fail", async () => {
    const p = await detectPlatform({
      userAgent: UA.lin,
      userAgentData: {
        getHighEntropyValues: () => Promise.reject(new Error("no")),
      },
    });
    expect(p.os).toBe("linux");
  });
});

describe("pickDownload", () => {
  const assets = TARGETS.map((t) => parseAsset(assetName(t.id, V))!);
  it("picks per platform and serves both Mac archs with the universal dmg", () => {
    expect(
      pickDownload(assets, { os: "windows", arch: "arm64" }).primary?.name,
    ).toContain("windows_arm64");
    expect(
      pickDownload(assets, { os: "windows", arch: "unknown" }).primary?.name,
    ).toContain("windows_x64");
    expect(
      pickDownload(assets, { os: "linux", arch: "arm64" }).primary?.name,
    ).toContain("aarch64");
    expect(
      pickDownload(assets, { os: "macos", arch: "arm64" }).primary?.name,
    ).toContain("macos_universal");
    expect(
      pickDownload(assets, { os: "macos", arch: "x64" }).primary?.name,
    ).toContain("macos_universal");
    expect(
      pickDownload(assets, { os: "unknown", arch: "unknown" }).primary,
    ).toBeNull();
    expect(pickDownload(assets, { os: "linux", arch: "x64" }).all).toHaveLength(
      5,
    );
  });
});

describe("fetchLatestRelease", () => {
  afterEach(() => vi.useRealTimers());
  const body = {
    tag_name: `v${V}`,
    assets: [
      {
        name: `Shir_${V}_macos_universal.dmg`,
        size: 5,
        browser_download_url: "u",
      },
      { name: "latest.json", size: 1, browser_download_url: "j" },
    ],
  };

  it("calls the GitHub API and keeps only installers", async () => {
    const f = vi.fn().mockResolvedValue({ ok: true, json: async () => body });
    const r = await fetchLatestRelease(f);
    expect(f.mock.calls[0]?.[0]).toBe(
      "https://api.github.com/repos/kdcllc/shir/releases/latest",
    );
    expect(r.version).toBe(V);
    expect(r.assets).toHaveLength(1);
  });

  it("rejects on a rate limit or an empty release", async () => {
    await expect(
      fetchLatestRelease(async () => ({ ok: false, json: async () => ({}) })),
    ).rejects.toThrow();
    await expect(
      fetchLatestRelease(async () => ({
        ok: true,
        json: async () => ({ tag_name: "v1.0.0", assets: [] }),
      })),
    ).rejects.toThrow();
  });

  it("aborts after 5 seconds", async () => {
    vi.useFakeTimers();
    const hang = (_u: string, init?: { signal?: AbortSignal }) =>
      new Promise<never>((_, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(new Error("aborted")),
        );
      });
    const p = fetchLatestRelease(hang);
    const assertion = expect(p).rejects.toThrow("aborted");
    await vi.advanceTimersByTimeAsync(5000);
    await assertion;
  });
});
