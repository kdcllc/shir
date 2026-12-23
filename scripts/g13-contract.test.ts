// G13 cross-task contract: dependency pins, capability, updater config, release
// asset names vs the site's parseAsset, chords-db commit, docs and Pages.
// Each check is a pure helper returning problems; it is asserted empty on the
// real files and non-empty on a mutated in-memory copy (negative self-test).
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  TARGETS,
  assetName,
  releaseAssets,
  updaterManifest,
} from "./release/release-plan.mjs";
import { parseAsset } from "../apps/site/src/app/downloads";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string): string =>
  readFileSync(path.join(root, rel), "utf8");

const NPM = [
  "svguitar",
  "@tauri-apps/plugin-updater",
  "@tauri-apps/plugin-process",
];
const CRATES = ["tauri-plugin-updater", "tauri-plugin-process"];
const CONSUMERS: Record<string, string> = {
  svguitar: "packages/chord-render/package.json",
  "@tauri-apps/plugin-updater": "apps/desktop/package.json",
  "@tauri-apps/plugin-process": "apps/desktop/package.json",
};
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

interface Src {
  workspace: string;
  pkgs: Record<string, string>;
  stack: string;
  cargoToml: string;
  cargoLock: string;
}
const realSrc = (): Src => ({
  workspace: read("pnpm-workspace.yaml"),
  pkgs: Object.fromEntries(
    [...new Set(Object.values(CONSUMERS))].map((p) => [p, read(p)]),
  ),
  stack: read("docs/STACK.md"),
  cargoToml: read("apps/desktop/src-tauri/Cargo.toml"),
  cargoLock: read("apps/desktop/src-tauri/Cargo.lock"),
});

function stackVersion(stack: string, name: string): string | null {
  const m = new RegExp(
    `\\|[^|]*\\|\\s*\`${esc(name)}\`\\s*\\|\\s*([^\\s|]+)\\s*\\|[^|]*\\|\\s*installed \\(G13\\)`,
  ).exec(stack);
  return m ? (m[1] as string) : null;
}

export function depProblems(s: Src): string[] {
  const out: string[] = [];
  for (const n of NPM) {
    const cat = new RegExp(
      `^\\s*"?${esc(n)}"?:\\s*"?([^"\\s]+)"?\\s*$`,
      "m",
    ).exec(s.workspace)?.[1];
    if (!cat) out.push(`${n}: not in catalog`);
    const pkg = s.pkgs[CONSUMERS[n] as string] ?? "";
    if (!new RegExp(`"${esc(n)}":\\s*"catalog:"`).test(pkg))
      out.push(`${n}: not catalog: in consumer`);
    const sv = stackVersion(s.stack, n);
    if (sv === null) out.push(`${n}: not installed (G13) in STACK.md`);
    else if (sv !== cat) out.push(`${n}: STACK ${sv} != catalog ${cat}`);
  }
  for (const c of CRATES) {
    const toml = new RegExp(
      `^${esc(c)}\\s*=\\s*"=(\\d+\\.\\d+\\.\\d+)"`,
      "m",
    ).exec(s.cargoToml)?.[1];
    if (!toml) out.push(`${c}: not pinned =x.y.z in Cargo.toml`);
    const lock = new RegExp(`name = "${esc(c)}"\\nversion = "([^"]+)"`).exec(
      s.cargoLock,
    )?.[1];
    if (!lock) out.push(`${c}: not in Cargo.lock`);
    const sv = stackVersion(s.stack, c);
    if (sv === null) out.push(`${c}: not installed (G13) in STACK.md`);
    else if (sv !== toml) out.push(`${c}: STACK ${sv} != Cargo.toml ${toml}`);
    if (toml && lock && toml !== lock)
      out.push(`${c}: lock ${lock} != ${toml}`);
  }
  return out;
}

export function capProblems(cap: { permissions: string[] }): string[] {
  const out: string[] = [];
  for (const p of ["updater:default", "process:allow-restart"])
    if (!cap.permissions.includes(p)) out.push(`missing ${p}`);
  for (const p of cap.permissions)
    if (p.startsWith("updater:") && p !== "updater:default")
      out.push(`extra ${p}`);
  return out;
}

interface Conf {
  bundle?: Record<string, unknown>;
  plugins?: { updater?: Record<string, unknown> };
}
export function confProblems(conf: Conf): string[] {
  const out: string[] = [];
  const u = conf.plugins?.updater as
    | {
        endpoints?: string[];
        pubkey?: string;
        windows?: { installMode?: string };
      }
    | undefined;
  if (!u) return ["no plugins.updater"];
  if (
    JSON.stringify(u.endpoints) !==
    JSON.stringify([
      "https://github.com/kdcllc/shir/releases/latest/download/latest.json",
    ])
  )
    out.push("endpoint mismatch");
  const key = u.pubkey ?? "";
  if (!/^[A-Za-z0-9+/]+=*$/.test(key) || key === "")
    out.push("pubkey not base64");
  else if (
    !Buffer.from(key, "base64")
      .toString("utf8")
      .startsWith("untrusted comment: minisign public key")
  )
    out.push("pubkey not minisign");
  if (u.windows?.installMode !== "passive") out.push("installMode not passive");
  if (conf.bundle && "createUpdaterArtifacts" in conf.bundle)
    out.push("createUpdaterArtifacts set");
  if (JSON.stringify(conf).includes("createUpdaterArtifacts"))
    out.push("createUpdaterArtifacts present");
  return out;
}

const SIX = [
  "darwin-aarch64",
  "darwin-x86_64",
  "linux-aarch64",
  "linux-x86_64",
  "windows-aarch64",
  "windows-x86_64",
];
const V = "1.2.3";
export function releaseProblems(
  manifestKeys: string[],
  assets: string[],
  parse: (n: string) => unknown,
): string[] {
  const out: string[] = [];
  if (JSON.stringify([...manifestKeys].sort()) !== JSON.stringify(SIX))
    out.push(`manifest keys ${manifestKeys.sort().join(",")}`);
  const installers = TARGETS.map((t) => assetName(t.id, V));
  for (const n of installers) {
    if (!assets.includes(n)) out.push(`assets lacks ${n}`);
    if (!parse(n)) out.push(`parseAsset rejects ${n}`);
  }
  for (const n of assets)
    if (/\.sig$|\.app\.tar\.gz$|^latest\.json$/.test(n) && parse(n))
      out.push(`parseAsset accepts ${n}`);
  return out;
}
const realKeys = (): string[] =>
  Object.keys(
    updaterManifest({
      version: V,
      tag: `v${V}`,
      pubDate: "x",
      readSig: () => "s",
    }).platforms,
  );
const parse = (n: string): unknown => parseAsset(n);

describe("g13 contract", () => {
  describe("(a) dependency pins", () => {
    it("real files agree", () => expect(depProblems(realSrc())).toEqual([]));
    it("detects a version drift and a missing catalog entry", () => {
      const s = realSrc();
      expect(
        depProblems({ ...s, stack: s.stack.replace("2.11.1", "2.11.2") }),
      ).toContainEqual(expect.stringContaining("svguitar"));
      expect(
        depProblems({
          ...s,
          workspace: s.workspace.replace(/ {2}svguitar:.*\n/, ""),
        }),
      ).toContain("svguitar: not in catalog");
    });
    it("detects a loose crate pin and a non-catalog consumer", () => {
      const s = realSrc();
      expect(
        depProblems({
          ...s,
          cargoToml: s.cargoToml.replace('"=2.14.1"', '"2.14.1"'),
        }),
      ).toContain("tauri-plugin-updater: not pinned =x.y.z in Cargo.toml");
      const p = { ...s.pkgs };
      p["apps/desktop/package.json"] = (
        p["apps/desktop/package.json"] ?? ""
      ).replace(
        '"@tauri-apps/plugin-updater": "catalog:"',
        '"@tauri-apps/plugin-updater": "2.14.1"',
      );
      expect(depProblems({ ...s, pkgs: p })).toContain(
        "@tauri-apps/plugin-updater: not catalog: in consumer",
      );
    });
  });

  describe("(b) capability", () => {
    const cap = JSON.parse(
      read("apps/desktop/src-tauri/capabilities/default.json"),
    );
    it("real capability is exact", () => expect(capProblems(cap)).toEqual([]));
    it("flags a missing and an extra permission", () => {
      const p: string[] = cap.permissions;
      expect(
        capProblems({
          permissions: p.filter((x) => x !== "process:allow-restart"),
        }),
      ).toContain("missing process:allow-restart");
      expect(
        capProblems({ permissions: [...p, "updater:allow-download"] }),
      ).toContain("extra updater:allow-download");
    });
  });

  describe("(c) updater config", () => {
    const conf = JSON.parse(read("apps/desktop/src-tauri/tauri.conf.json"));
    it("real config is valid", () => expect(confProblems(conf)).toEqual([]));
    it("flags createUpdaterArtifacts, a bad key, a wrong mode", () => {
      const m = structuredClone(conf);
      m.bundle = { ...(m.bundle ?? {}), createUpdaterArtifacts: true };
      expect(confProblems(m)).toContain("createUpdaterArtifacts set");
      const k = structuredClone(conf);
      k.plugins.updater.pubkey = Buffer.from("hello").toString("base64");
      expect(confProblems(k)).toContain("pubkey not minisign");
      const w = structuredClone(conf);
      w.plugins.updater.windows.installMode = "quiet";
      expect(confProblems(w)).toContain("installMode not passive");
    });
  });

  describe("(d) release names vs site parseAsset", () => {
    const assets = releaseAssets(V);
    it("real release-plan and parseAsset agree", () => {
      expect(releaseProblems(realKeys(), assets, parse)).toEqual([]);
      expect(assets.filter((n) => parseAsset(n)).length).toBe(5);
    });
    it("flags a missing darwin-x86_64 key", () => {
      const keys = realKeys().filter((k) => k !== "darwin-x86_64");
      expect(releaseProblems(keys, assets, parse)).toContainEqual(
        expect.stringContaining("manifest keys"),
      );
    });
    it("flags a parser that accepts a .sig or misses an installer", () => {
      expect(releaseProblems(realKeys(), assets, () => ({}))).toContainEqual(
        expect.stringContaining(".sig"),
      );
      expect(releaseProblems(realKeys(), assets, () => null)).toContainEqual(
        expect.stringContaining("rejects"),
      );
    });
  });

  describe("(e) chords-db commit", () => {
    const commits = (stack: string, prov: string, lookup: string): string[] => [
      /CHORDS_DB_COMMIT = "([0-9a-f]{40})"/.exec(lookup)?.[1] ?? "",
      (JSON.parse(prov) as { commit: string }).commit,
      stackVersion(stack, "tabsy-gr/chords-db") ?? "",
    ];
    const real = (): string[] =>
      commits(
        read("docs/STACK.md"),
        read("packages/chord-core/src/diagram/guitar.provenance.json"),
        read("packages/chord-core/src/diagram/lookup.ts"),
      );
    it("is equal across the three sources", () => {
      const c = real();
      expect(c[0]).toMatch(/^[0-9a-f]{40}$/);
      expect(new Set(c).size).toBe(1);
    });
    it("detects a drifted copy", () => {
      const c = commits(
        read("docs/STACK.md").replace("43f8b4a7", "00000000"),
        read("packages/chord-core/src/diagram/guitar.provenance.json"),
        read("packages/chord-core/src/diagram/lookup.ts"),
      );
      expect(new Set(c).size).toBeGreaterThan(1);
    });
  });

  describe("(f) DESKTOP.md", () => {
    const check = (t: string): boolean => {
      const i = t.indexOf("## Out of scope");
      const sect = i < 0 ? "" : (t.slice(i).split(/\n## /)[0] ?? "");
      return (
        i >= 0 &&
        !sect.includes("Chord diagrams.") &&
        t.includes("shir.diagrams") &&
        t.includes("shir.updates")
      );
    };
    it("is updated", () => expect(check(read("docs/DESKTOP.md"))).toBe(true));
    it("detects the stale entry", () =>
      expect(
        check(
          read("docs/DESKTOP.md").replace(
            "## Out of scope\n",
            "## Out of scope\n\n- Chord diagrams.\n",
          ),
        ),
      ).toBe(false));
  });

  describe("(g) pages and base", () => {
    const ok = (pages: string, vite: string): boolean =>
      /path:\s*apps\/site\/dist\b/.test(pages) &&
      /base:\s*"\/shir\/"/.test(vite);
    it("deploys apps/site/dist with base /shir/", () =>
      expect(
        ok(
          read(".github/workflows/pages.yml"),
          read("apps/site/vite.config.ts"),
        ),
      ).toBe(true));
    it("detects a wrong path or base", () => {
      const p = read(".github/workflows/pages.yml");
      const v = read("apps/site/vite.config.ts");
      expect(ok(p.replace("apps/site/dist", "dist"), v)).toBe(false);
      expect(ok(p, v.replace('"/shir/"', '"/"'))).toBe(false);
    });
  });

  describe("e2e launch env", () => {
    it("buildLaunchEnv carries SHIR_NO_UPDATE_CHECK=1", () =>
      expect(read("e2e/src/launch.ts")).toMatch(/SHIR_NO_UPDATE_CHECK:\s*"1"/));
  });
});
