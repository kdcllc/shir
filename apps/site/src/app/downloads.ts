export const RELEASES_URL = "https://github.com/kdcllc/shir/releases/latest";
export const LATEST_API =
  "https://api.github.com/repos/kdcllc/shir/releases/latest";
export const FETCH_TIMEOUT_MS = 5000;

export type OsId = "windows" | "linux" | "macos";
export type ArchId = "x64" | "arm64" | "universal";
export interface ParsedAsset {
  name: string;
  version: string;
  os: OsId;
  arch: ArchId;
  size: number;
  url: string;
}
export interface Platform {
  os: OsId | "unknown";
  arch: "x64" | "arm64" | "unknown";
}
export interface LatestRelease {
  version: string;
  assets: ParsedAsset[];
}

const ASSET_RE =
  /^Shir_(\d+\.\d+\.\d+)_(windows_x64-setup\.exe|windows_arm64-setup\.exe|linux_x86_64\.AppImage|linux_aarch64\.AppImage|macos_universal\.dmg)$/;
const KINDS: Record<string, { os: OsId; arch: ArchId }> = {
  "windows_x64-setup.exe": { os: "windows", arch: "x64" },
  "windows_arm64-setup.exe": { os: "windows", arch: "arm64" },
  "linux_x86_64.AppImage": { os: "linux", arch: "x64" },
  "linux_aarch64.AppImage": { os: "linux", arch: "arm64" },
  "macos_universal.dmg": { os: "macos", arch: "universal" },
};

/** Match exactly the release asset names; everything else (.sig, latest.json, ...) is null. */
export function parseAsset(
  name: string,
  size = 0,
  url = "",
): ParsedAsset | null {
  const m = ASSET_RE.exec(name);
  if (!m) return null;
  const kind = KINDS[m[2] as string];
  if (!kind) return null;
  return { name, version: m[1] as string, ...kind, size, url };
}

interface UaData {
  getHighEntropyValues?: (hints: string[]) => Promise<{
    architecture?: string;
    bitness?: string;
    platform?: string;
  }>;
}
export interface NavLike {
  userAgent?: string;
  platform?: string;
  userAgentData?: UaData;
}

function osFromText(text: string): Platform["os"] {
  if (/win/i.test(text)) return "windows";
  if (/android/i.test(text)) return "unknown";
  if (/mac/i.test(text)) return "macos";
  if (/linux|x11|cros/i.test(text)) return "linux";
  return "unknown";
}
function archFromText(text: string): Platform["arch"] {
  if (/arm64|aarch64|\barm\b/i.test(text)) return "arm64";
  if (/x86_64|x64|amd64|win64|x86|wow64/i.test(text)) return "x64";
  return "unknown";
}

export async function detectPlatform(nav: NavLike): Promise<Platform> {
  const ua = nav.userAgent ?? "";
  const data = nav.userAgentData;
  if (data?.getHighEntropyValues) {
    try {
      const v = await data.getHighEntropyValues([
        "architecture",
        "bitness",
        "platform",
      ]);
      const os = osFromText(`${v.platform ?? ""}`);
      const arch = archFromText(`${v.architecture ?? ""}`);
      if (os !== "unknown") {
        return { os, arch: arch === "unknown" ? archFromText(ua) : arch };
      }
    } catch {
      /* fall back to the UA string */
    }
  }
  return {
    os: osFromText(`${ua} ${nav.platform ?? ""}`),
    arch: archFromText(ua),
  };
}

export interface Pick {
  primary: ParsedAsset | null;
  all: ParsedAsset[];
}

/** Primary asset for a platform (macOS universal serves arm64 and x64 Macs). */
export function pickDownload(
  assets: readonly ParsedAsset[],
  platform: Platform,
): Pick {
  const all = [...assets];
  let primary: ParsedAsset | null = null;
  if (platform.os === "macos") {
    primary = all.find((a) => a.os === "macos") ?? null;
  } else if (platform.os === "windows" || platform.os === "linux") {
    const arch = platform.arch === "arm64" ? "arm64" : "x64";
    primary = all.find((a) => a.os === platform.os && a.arch === arch) ?? null;
  }
  return { primary, all };
}

type FetchLike = (
  input: string,
  init?: { signal?: AbortSignal; headers?: Record<string, string> },
) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

/** Latest release from the GitHub API; rejects on any failure or after 5 s. */
export async function fetchLatestRelease(
  fetchImpl: FetchLike,
  signal?: AbortSignal,
): Promise<LatestRelease> {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener("abort", onAbort);
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetchImpl(LATEST_API, {
      signal: controller.signal,
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!res.ok) throw new Error("release request failed");
    const body = (await res.json()) as {
      tag_name?: string;
      assets?: {
        name?: string;
        size?: number;
        browser_download_url?: string;
      }[];
    };
    const assets: ParsedAsset[] = [];
    for (const a of body.assets ?? []) {
      const parsed = parseAsset(
        a.name ?? "",
        a.size ?? 0,
        a.browser_download_url ?? "",
      );
      if (parsed) assets.push(parsed);
    }
    const version = (body.tag_name ?? "").replace(/^v/, "");
    if (!version || assets.length === 0) throw new Error("no usable assets");
    return { version, assets };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

export function formatSize(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
