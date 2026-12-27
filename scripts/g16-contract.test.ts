// G16 contract: the opener plugin is pinned, registered, scoped to the developer
// website only, and kept out of the chord packages. Each check is a pure helper
// returning problems; it is asserted empty on the real files and non-empty on a
// mutated in-memory copy (negative self-test).
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string): string =>
  readFileSync(path.join(root, rel), "utf8");

const TAURI = "apps/desktop/src-tauri";
const CRATE = "tauri-plugin-opener";
const NPM = "@tauri-apps/plugin-opener";
const URL_SCOPE = "https://kdcllc.github.io/*";

export function pinProblems(cargoToml: string, cargoLock: string): string[] {
  const pin = new RegExp(`^${CRATE}\\s*=\\s*"=(\\d+\\.\\d+\\.\\d+)"`, "m").exec(
    cargoToml,
  )?.[1];
  if (!pin) return [`${CRATE}: not pinned =x.y.z in Cargo.toml`];
  const lock = new RegExp(`name = "${CRATE}"\\nversion = "([^"]+)"`).exec(
    cargoLock,
  )?.[1];
  return lock === pin ? [] : [`${CRATE}: Cargo.lock ${lock} != ${pin}`];
}

export function initProblems(libRs: string): string[] {
  return libRs.includes(".plugin(tauri_plugin_opener::init())")
    ? []
    : ["lib.rs does not register the opener plugin"];
}

interface Capability {
  windows?: string[];
  permissions: (string | { identifier: string; allow?: { url?: string }[] })[];
}

/** `files` maps every file name in capabilities/ to its source. */
export function capProblems(files: Record<string, string>): string[] {
  const out: string[] = [];
  for (const [name, src] of Object.entries(files))
    if (name !== "opener.json" && src.includes("opener:"))
      out.push(`${name}: has an opener permission`);
  const src = files["opener.json"];
  if (!src) return [...out, "opener.json: missing"];
  const cap = JSON.parse(src) as Capability;
  if (JSON.stringify(cap.windows) !== JSON.stringify(["main"]))
    out.push("opener.json: windows must be exactly main");
  const want = [
    { identifier: "opener:allow-open-url", allow: [{ url: URL_SCOPE }] },
  ];
  if (JSON.stringify(cap.permissions) !== JSON.stringify(want))
    out.push("opener.json: permission must be allow-open-url for one URL");
  return out;
}

export function jsProblems(
  desktopPkg: string,
  chordPkgs: Record<string, string>,
): string[] {
  const out: string[] = [];
  const deps = (JSON.parse(desktopPkg) as { dependencies?: object })
    .dependencies as Record<string, string> | undefined;
  if (deps?.[NPM] !== "catalog:") out.push(`desktop: ${NPM} not catalog:`);
  for (const [name, src] of Object.entries(chordPkgs))
    if (src.includes(NPM)) out.push(`${name}: depends on ${NPM}`);
  return out;
}

const cargoToml = read(`${TAURI}/Cargo.toml`);
const cargoLock = read(`${TAURI}/Cargo.lock`);
const libRs = read(`${TAURI}/src/lib.rs`);
const caps = Object.fromEntries(
  readdirSync(path.join(root, TAURI, "capabilities")).map((f) => [
    f,
    read(`${TAURI}/capabilities/${f}`),
  ]),
);
const desktopPkg = read("apps/desktop/package.json");
const chordPkgs = Object.fromEntries(
  ["chord-core", "chord-render"].map((n) => [
    n,
    read(`packages/${n}/package.json`),
  ]),
);

describe("G16 opener plugin", () => {
  it("(a) pins the crate exactly and locks that version", () => {
    expect(pinProblems(cargoToml, cargoLock)).toEqual([]);
    const loose = cargoToml.replace(`${CRATE} = "=`, `${CRATE} = "`);
    expect(pinProblems(loose, cargoLock)).not.toEqual([]);
    expect(pinProblems(cargoToml, "")).not.toEqual([]);
  });

  it("(b) registers the plugin", () => {
    expect(initProblems(libRs)).toEqual([]);
    expect(
      initProblems(libRs.replace("tauri_plugin_opener::init()", "")),
    ).not.toEqual([]);
  });

  it("(c) permits only open-url for the developer website", () => {
    expect(capProblems(caps)).toEqual([]);
    const own = caps["opener.json"] as string;
    const mutants: Record<string, string>[] = [
      { ...caps, "opener.json": own.replace("github.io/*", "github.io*") },
      { ...caps, "opener.json": own.replace('["main"]', '["*"]') },
      {
        ...caps,
        "opener.json": own.replace(
          '"permissions": [',
          '"permissions": ["opener:default",',
        ),
      },
      { ...caps, "default.json": '{"permissions":["opener:default"]}' },
    ];
    for (const m of mutants) expect(capProblems(m)).not.toEqual([]);
  });

  it("(d)(e) uses the catalog in desktop only", () => {
    expect(jsProblems(desktopPkg, chordPkgs)).toEqual([]);
    expect(jsProblems('{"dependencies":{}}', chordPkgs)).not.toEqual([]);
    expect(
      jsProblems(desktopPkg, { "chord-core": `"${NPM}": "catalog:"` }),
    ).not.toEqual([]);
  });
});
