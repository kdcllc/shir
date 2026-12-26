// G9 contract: .github/workflows/release.yml (trigger and gate, least privilege,
// script delegation, native targets, no expression interpolation in `run:`,
// publish command) and ci.yml's debug-bundle upload. Every check is a pure
// helper `(yamlText) => string[]` of problems, asserted empty on the real file,
// empty on a minimal good sample (true negative) and non-empty on synthetic
// violating samples (true positives). No YAML library: line/regex parsing.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { TARGETS } from "./release/release-plan.mjs";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const abs = (rel: string): string => path.join(repoRoot, rel);
const read = (rel: string): string => readFileSync(abs(rel), "utf8");

interface Manifest {
  scripts?: Record<string, string>;
}
const readManifest = (dir: string): Manifest =>
  JSON.parse(read(`${dir}/package.json`)) as Manifest;
const rootScripts = readManifest(".").scripts ?? {};

const WORKSPACES: Record<string, string> = {
  "apps/desktop": "desktop",
  "packages/chord-core": "chord-core",
  "packages/chord-render": "chord-render",
  "packages/test-fixtures": "test-fixtures",
  e2e: "e2e",
};

const RELEASE = ".github/workflows/release.yml";
const CI = ".github/workflows/ci.yml";
const PAGES = ".github/workflows/pages.yml";

// ---------------------------------------------------------------------------
// line-based YAML helpers
// ---------------------------------------------------------------------------

const indentOf = (l: string): number => /^ */.exec(l)?.[0].length ?? 0;
const lines = (t: string): string[] => t.split(/\r?\n/);
const squash = (s: string): string => s.replace(/\s+/g, " ").trim();

/** Lines after `lines[idx]` that are blank or indented deeper than it. */
function bodyAfter(all: string[], idx: number): string[] {
  const base = indentOf(all[idx] ?? "");
  const out: string[] = [];
  for (let j = idx + 1; j < all.length; j++) {
    const l = all[j] ?? "";
    if (l.trim() !== "" && indentOf(l) <= base) break;
    out.push(l);
  }
  return out;
}

interface Key {
  value: string;
  body: string[];
}

/** Key at exactly `indent` columns within `all`; undefined when absent. */
function keyAt(all: string[], key: string, indent: number): Key | undefined {
  const re = new RegExp(`^ {${indent}}${key}:\\s*(.*)$`);
  for (let i = 0; i < all.length; i++) {
    const m = re.exec(all[i] ?? "");
    if (m) return { value: (m[1] ?? "").trim(), body: bodyAfter(all, i) };
  }
  return undefined;
}

const topKey = (yaml: string, key: string): Key | undefined =>
  keyAt(lines(yaml), key, 0);

function jobs(yaml: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const section = topKey(yaml, "jobs");
  if (!section) return out;
  let name: string | undefined;
  for (const l of section.body) {
    const m = /^ {2}([\w-]+):\s*$/.exec(l);
    if (m) {
      name = m[1];
      out.set(name ?? "", []);
    } else if (name !== undefined) {
      out.get(name)?.push(l);
    }
  }
  return out;
}

const jobKey = (job: string[], key: string): Key | undefined =>
  keyAt(job, key, 4);

/** Steps of a job as arrays of lines (each step starts at `      - `). */
function stepsOf(job: string[]): string[][] {
  const steps = jobKey(job, "steps");
  if (!steps) return [];
  const out: string[][] = [];
  for (const l of steps.body) {
    if (/^ {6}- /.test(l)) out.push([l]);
    else if (l.trim() !== "") out.at(-1)?.push(l);
  }
  return out;
}

function allSteps(yaml: string): { job: string; text: string }[] {
  return [...jobs(yaml)].flatMap(([job, jl]) =>
    stepsOf(jl).map((s) => ({ job, text: s.join("\n") })),
  );
}

/** Flow-sequence value `[a, b]` -> items; undefined when not a flow sequence. */
function flowList(value: string | undefined): string[] | undefined {
  const m = /^\[(.*)\]$/.exec((value ?? "").trim());
  if (!m) return undefined;
  return (m[1] ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s !== "");
}

/** `key: value` pairs of a simple mapping body. */
function mapOf(key: Key | undefined): Record<string, string> | undefined {
  if (!key) return undefined;
  if (key.value !== "") return { "*": key.value };
  const out: Record<string, string> = {};
  for (const l of key.body) {
    const m = /^\s+([\w-]+):\s*(.*)$/.exec(l);
    if (m) out[m[1] ?? ""] = (m[2] ?? "").trim();
  }
  return out;
}

/** Scalar text of a key: a block scalar's body (folded) or the inline value. */
function scalarOf(key: Key | undefined): string {
  if (!key) return "";
  if (/^[|>]/.test(key.value)) return squash(key.body.join(" "));
  return squash(key.value);
}

/** Every `run:` value (inline, `- run:`, block-scalar bodies) as joined lines. */
function runTexts(yaml: string): string[] {
  const all = lines(yaml);
  const out: string[] = [];
  for (let i = 0; i < all.length; i++) {
    const m = /^(\s*)(-\s+)?run:\s*(.*)$/.exec(all[i] ?? "");
    if (!m) continue;
    const keyCol = (m[1] ?? "").length + (m[2] ?? "").length;
    const value = (m[3] ?? "").trim();
    const parts: string[] = /^[|>]/.test(value) || value === "" ? [] : [value];
    let j = i + 1;
    for (; j < all.length; j++) {
      const l = all[j] ?? "";
      if (l.trim() === "") continue;
      if (indentOf(l) <= keyCol) break;
      parts.push(l.trim());
    }
    i = j - 1;
    out.push(parts.join("\n"));
  }
  return out;
}

/** Run commands with backslash continuations joined onto one line. */
const runCommands = (yaml: string): string[] =>
  runTexts(yaml)
    .join("\n")
    .replace(/\\\r?\n\s*/g, " ")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "");

// ---------------------------------------------------------------------------
// checks on release.yml
// ---------------------------------------------------------------------------

/** 1. Only `workflow_run` on the CI workflow, completed, branches [main]. */
function checkTrigger(release: string, ciName: string): string[] {
  const p: string[] = [];
  const on = topKey(release, "on");
  if (!on) return ["no top-level `on:`"];
  if (on.value !== "") return [`\`on:\` must be a mapping, got '${on.value}'`];
  const keys = on.body.flatMap((l) => {
    const m = /^ {2}([\w-]+):/.exec(l);
    return m ? [m[1] ?? ""] : [];
  });
  if (keys.join(",") !== "workflow_run") {
    p.push(`triggers must be only workflow_run, got [${keys.join(", ")}]`);
  }
  const wr = keyAt(on.body, "workflow_run", 2);
  const sub = (k: string): string[] | undefined => {
    const v = keyAt(wr?.body ?? [], k, 4)?.value;
    return flowList(v);
  };
  const workflows = sub("workflows");
  if (workflows?.join(",") !== ciName) {
    p.push(
      `workflows must be [${ciName}] (ci.yml name), got ${String(workflows)}`,
    );
  }
  if (sub("types")?.join(",") !== "completed")
    p.push("types must be [completed]");
  if (sub("branches")?.join(",") !== "main") p.push("branches must be [main]");
  return p;
}

/** 2. Gate on the plan job; build and publish depend on the plan decision. */
function checkGate(release: string): string[] {
  const p: string[] = [];
  const all = jobs(release);
  const plan = all.get("plan");
  if (!plan) return ["no plan job"];
  const gate = scalarOf(jobKey(plan, "if"));
  for (const needle of [
    "github.event.workflow_run.conclusion == 'success'",
    "github.event.workflow_run.event == 'push'",
    "github.event.workflow_run.head_branch == 'main'",
    "github.event.workflow_run.head_repository.full_name == github.repository",
  ]) {
    if (!gate.includes(needle)) p.push(`plan gate lacks: ${needle}`);
  }
  for (const name of ["build", "publish"]) {
    const g = scalarOf(jobKey(all.get(name) ?? [], "if"));
    if (g !== "needs.plan.outputs.release == 'true'") {
      p.push(`${name} must be gated on needs.plan.outputs.release == 'true'`);
    }
  }
  return p;
}

/** 3. Serialised releases that never cancel an in-flight publish. */
function checkConcurrency(release: string): string[] {
  const p: string[] = [];
  const m = mapOf(topKey(release, "concurrency"));
  if (!m?.group) p.push("concurrency group is not set");
  if (m?.["cancel-in-progress"] !== "false") {
    p.push("concurrency cancel-in-progress must be false");
  }
  return p;
}

/** 4. Least privilege (Phase 3 note N-b). */
function checkPermissions(release: string): string[] {
  const p: string[] = [];
  const same = (
    got: Record<string, string> | undefined,
    want: Record<string, string>,
  ): boolean =>
    got !== undefined &&
    JSON.stringify(Object.entries(got).sort()) ===
      JSON.stringify(Object.entries(want).sort());
  if (!same(mapOf(topKey(release, "permissions")), { contents: "read" })) {
    p.push("top-level permissions must be exactly {contents: read}");
  }
  const allowed: Record<string, Record<string, string>> = {
    plan: { contents: "read", "pull-requests": "read" },
    build: { contents: "read" },
    publish: { contents: "write" },
  };
  for (const [name, job] of jobs(release)) {
    const got = mapOf(jobKey(job, "permissions"));
    const want = allowed[name];
    if (!want) {
      p.push(`unexpected job '${name}'`);
      continue;
    }
    if (!same(got, want)) {
      p.push(
        `job '${name}' permissions must be exactly ${JSON.stringify(want)}, got ${JSON.stringify(got)}`,
      );
    }
  }
  for (const [name, job] of jobs(release)) {
    if (name === "publish") continue;
    if (
      /\bwrite(-all)?\b/.test(jobKey(job, "permissions")?.body.join("\n") ?? "")
    ) {
      p.push(`job '${name}' grants a write permission`);
    }
  }
  return p;
}

/** 5. Delegation to release-plan.mjs and a matrix from the plan's output. */
function checkScriptDelegation(release: string): string[] {
  const p: string[] = [];
  const cmds = runCommands(release);
  const find = (sub: string): string | undefined =>
    cmds.find((c) => new RegExp(`release-plan\\.mjs\\s+${sub}\\b`).test(c));
  const plan = find("plan");
  if (!plan) p.push("no `release-plan.mjs plan` invocation");
  else {
    for (const f of [
      "--commits-file",
      "--pulls-dir",
      "--merged-tags-file",
      "--head-tags-file",
    ]) {
      if (!plan.includes(f)) p.push(`plan invocation lacks ${f}`);
    }
  }
  for (const sub of ["targets", "version-config", "asset-name"]) {
    if (!find(sub)) p.push(`no \`release-plan.mjs ${sub}\` invocation`);
  }
  const notes = find("notes");
  if (!notes?.includes("--sums-file")) {
    p.push("no `release-plan.mjs notes --sums-file` invocation");
  }
  const all = jobs(release);
  const build = all.get("build") ?? [];
  const matrix = keyAt(keyAt(build, "strategy", 4)?.body ?? [], "matrix", 6);
  const target = keyAt(matrix?.body ?? [], "target", 8)?.value ?? "";
  if (
    !/^\$\{\{\s*fromJSON\(needs\.plan\.outputs\.targets\)\s*\}\}$/.test(target)
  ) {
    p.push("matrix.target must be fromJSON(needs.plan.outputs.targets)");
  }
  if (
    (matrix?.body ?? []).some((l) => /\b(include|runner|runs-on|os):/.test(l))
  ) {
    p.push("matrix must not hard-code a runner list");
  }
  const outputs = jobKey(all.get("plan") ?? [], "outputs")?.body.join("\n");
  if (!/^\s+targets:\s*\S/m.test(outputs ?? "")) {
    p.push("plan job lacks a `targets` output");
  }
  return p;
}

interface TargetLike {
  runner: string;
  bundle: string;
  hostTriple: string;
  os: string;
  tauriTarget?: string | null;
  rustTargets?: readonly string[];
}

/** 6. The five native targets (takes the script's TARGETS array). */
function checkTargets(targets: readonly TargetLike[]): string[] {
  const p: string[] = [];
  const want: Record<string, { triple: string; bundle: string }> = {
    "windows-latest": {
      triple: "x86_64-pc-windows-msvc",
      bundle: "nsis",
    },
    "windows-11-arm": {
      triple: "aarch64-pc-windows-msvc",
      bundle: "nsis",
    },
    "ubuntu-22.04": {
      triple: "x86_64-unknown-linux-gnu",
      bundle: "appimage",
    },
    "ubuntu-22.04-arm": {
      triple: "aarch64-unknown-linux-gnu",
      bundle: "appimage",
    },
    "macos-latest": {
      triple: "aarch64-apple-darwin",
      bundle: "app,dmg",
    },
  };
  if (targets.length !== 5) p.push(`expected 5 targets, got ${targets.length}`);
  const runners = targets.map((t) => t.runner).sort();
  if (runners.join(",") !== Object.keys(want).sort().join(",")) {
    p.push(`runners differ: ${runners.join(", ")}`);
  }
  for (const t of targets) {
    const w = want[t.runner];
    if (!w) continue;
    if (t.hostTriple !== w.triple) {
      p.push(`${t.runner}: hostTriple ${t.hostTriple} != ${w.triple}`);
    }
    if (t.bundle !== w.bundle) {
      p.push(`${t.runner}: bundle ${t.bundle} != ${w.bundle}`);
    }
  }
  const bundles = [...new Set(targets.map((t) => t.bundle))].sort();
  if (bundles.join(",") !== "app,dmg,appimage,nsis") {
    p.push(
      `bundles must be {nsis, appimage, app,dmg}, got {${bundles.join(", ")}}`,
    );
  }
  const mac = targets.find((t) => t.os === "macos");
  if (!mac) p.push("no macOS target");
  else {
    if (mac.tauriTarget !== "universal-apple-darwin") {
      p.push("macOS target must build universal-apple-darwin");
    }
    if (
      [...(mac.rustTargets ?? [])].sort().join(",") !==
      "aarch64-apple-darwin,x86_64-apple-darwin"
    ) {
      p.push("macOS target must add both Apple rust targets");
    }
  }
  for (const t of targets) {
    if (t.os !== "macos" && t.tauriTarget != null) {
      p.push(`${t.runner}: only macOS may pass --target`);
    }
  }
  return p;
}

/** 7. Architecture guard precedes a correctly shaped tauri build step. */
function checkBuildSteps(release: string): string[] {
  const p: string[] = [];
  const build = jobs(release).get("build");
  if (!build) return ["no build job"];
  const steps = stepsOf(build).map((s) => s.join("\n"));
  const guard = steps.findIndex(
    (s) =>
      /rustc -vV/.test(s) &&
      /host:/.test(s) &&
      /matrix\.target\.hostTriple/.test(s) &&
      /exit 1/.test(s),
  );
  const tauri = steps.findIndex((s) => /pnpm tauri build\b/.test(s));
  if (guard < 0) p.push("no step compares rustc -vV host with hostTriple");
  if (tauri < 0) p.push("no `pnpm tauri build` step");
  if (guard >= 0 && tauri >= 0 && guard >= tauri) {
    p.push("architecture guard must come before the build step");
  }
  const buildText = steps[tauri] ?? "";
  const cmds = runCommands(buildText).filter((c) =>
    /pnpm tauri build\b/.test(c),
  );
  for (const cmd of cmds) {
    if (!/--bundles\s/.test(cmd)) p.push("build lacks --bundles");
    if (!/--config\s/.test(cmd)) p.push("build lacks --config");
    if (/--debug\b/.test(cmd)) p.push("build must not use --debug");
    const stripped = cmd.replace(/--target "\$TAURI_TARGET"/g, "");
    if (/--target\b/.test(stripped)) {
      p.push('build may pass --target only as "$TAURI_TARGET"');
    }
  }
  if (/--target\s+"\$TAURI_TARGET"/.test(buildText)) {
    if (!/if \[ -n "\$TAURI_TARGET" \]/.test(buildText)) {
      p.push("--target must be guarded by a non-empty TAURI_TARGET check");
    }
    if (
      !/^\s+TAURI_TARGET:\s*\$\{\{\s*matrix\.target\.tauriTarget\s*\}\}\s*$/m.test(
        buildText,
      )
    ) {
      p.push("TAURI_TARGET must come from matrix.target.tauriTarget via env");
    }
  }
  return p;
}

/** 8. No `${{` inside any `run:` value (TS port of task 02 AC4's awk scanner). */
function checkRunInterpolation(yaml: string): string[] {
  const p: string[] = [];
  const all = lines(yaml);
  for (let i = 0; i < all.length; i++) {
    const m = /^(\s*)(-\s+)?run:\s*(.*)$/.exec(all[i] ?? "");
    if (!m) continue;
    const keyCol = (m[1] ?? "").length + (m[2] ?? "").length;
    const value = m[3] ?? "";
    if (!/^[|>]/.test(value) && value.includes("${{")) {
      p.push(`line ${i + 1}: ${all[i]?.trim()}`);
    }
    // Block-scalar body, or continuation lines of a multi-line plain scalar
    // (note N-g): everything indented deeper than the `run:` key.
    let j = i + 1;
    for (; j < all.length; j++) {
      const l = all[j] ?? "";
      if (l.trim() === "") continue;
      if (indentOf(l) <= keyCol) break;
      if (l.includes("${{")) p.push(`line ${j + 1}: ${l.trim()}`);
    }
    i = j - 1;
  }
  return p;
}

/** 9. Publish step: `gh release create` flags, checksum asset and notes. */
function checkPublish(release: string): string[] {
  const p: string[] = [];
  const publish = jobs(release).get("publish");
  if (!publish) return ["no publish job"];
  const cmds = runCommands(publish.join("\n"));
  const create = cmds.find((c) => /\bgh release create\b/.test(c));
  if (!create) return ["no `gh release create` command in publish"];
  for (const f of [
    "--target",
    "--generate-notes",
    "--latest",
    "--notes-file",
  ]) {
    if (!new RegExp(`${f}(\\s|$)`).test(create))
      p.push(`gh release create lacks ${f}`);
  }
  if (!/\bSHA256SUMS\.txt\b/.test(create)) {
    p.push("SHA256SUMS.txt is not uploaded by gh release create");
  }
  const notes = cmds.find((c) => /release-plan\.mjs\s+notes\b/.test(c));
  if (!notes?.includes("--sums-file")) {
    p.push("notes are not produced by `notes --sums-file`");
  }
  const notesOut = /--notes-file\s+(\S+)/
    .exec(create)?.[1]
    ?.replace(/^\.\.\//, "");
  if (notes && notesOut && !new RegExp(`>\\s*${notesOut}\\b`).test(notes)) {
    p.push(`--notes-file ${notesOut} is not what the notes command writes`);
  }
  if (!cmds.some((c) => /\bsha256sum\b.*>\s*SHA256SUMS\.txt/.test(c))) {
    p.push("SHA256SUMS.txt is not written with sha256sum");
  }
  return p;
}

/** 10. Every actions/checkout step sets persist-credentials: false. */
function checkCheckout(yaml: string): string[] {
  const steps = allSteps(yaml).filter((s) =>
    /uses:\s*actions\/checkout@/.test(s.text),
  );
  const p = steps
    .filter((s) => !/persist-credentials:\s*false\b/.test(s.text))
    .map((s) => `${s.job}: checkout without persist-credentials: false`);
  if (steps.length === 0) p.push("no actions/checkout step found");
  return p;
}

const PNPM_BUILTINS = new Set([
  "install",
  "i",
  "add",
  "exec",
  "dlx",
  "store",
  "config",
  "run",
  "-v",
  "--version",
]);

function pnpmPairs(commands: string[]): string[] {
  const out = new Set<string>();
  for (const cmd of commands) {
    for (const m of cmd.matchAll(
      /\bpnpm\s+(?:--filter\s+(\S+)\s+)?(?:run\s+)?(-{0,2}[a-z][\w:-]*)/g,
    )) {
      const script = m[2] ?? "";
      if (PNPM_BUILTINS.has(script)) continue;
      out.add(`${m[1] ?? "root"} ${script}`);
    }
  }
  return [...out].sort();
}

function resolvePair(pair: string): boolean {
  const [scope = "", script = ""] = pair.split(" ");
  if (scope === "root") return script in rootScripts;
  const dir = Object.keys(WORKSPACES).find((d) => WORKSPACES[d] === scope);
  return dir !== undefined && script in (readManifest(dir).scripts ?? {});
}

/** 11. Every pnpm script invoked in `run:` resolves to an existing script. */
function checkPnpmScripts(yaml: string): string[] {
  return pnpmPairs(runCommands(yaml))
    .filter((pair) => !resolvePair(pair))
    .map((pair) => `pnpm script does not resolve: ${pair}`);
}

/** The build job's steps as text. */
const buildStepTexts = (release: string): string[] =>
  stepsOf(jobs(release).get("build") ?? []).map((s) => s.join("\n"));

/** 12. Secrets appear only as values inside a step-level `env:` map. */
function checkSecretsInEnv(yaml: string): string[] {
  const p: string[] = [];
  const all = lines(yaml);
  for (let i = 0; i < all.length; i++) {
    const l = all[i] ?? "";
    if (!/\bsecrets\./.test(l)) continue;
    const n = indentOf(l);
    let owner = "";
    let ownerIndent = -1;
    for (let j = i - 1; j >= 0; j--) {
      const k = all[j] ?? "";
      if (k.trim() === "" || indentOf(k) >= n) continue;
      owner = k.trim();
      ownerIndent = indentOf(k);
      break;
    }
    if (owner !== "env:" || ownerIndent !== 8) {
      p.push(`line ${i + 1}: secret used outside a step env: ${l.trim()}`);
    }
  }
  return p;
}

/** 13. The build fails with ::error:: before building when the updater key is empty. */
function checkSigningKey(release: string): string[] {
  const p: string[] = [];
  const steps = buildStepTexts(release);
  const guard = steps.findIndex(
    (s) =>
      /-z "\$TAURI_SIGNING_PRIVATE_KEY"/.test(s) &&
      /::error::/.test(s) &&
      /exit 1/.test(s) &&
      /TAURI_SIGNING_PRIVATE_KEY:\s*\$\{\{\s*secrets\.TAURI_SIGNING_PRIVATE_KEY\s*\}\}/.test(
        s,
      ),
  );
  const build = steps.findIndex((s) => /pnpm tauri build\b/.test(s));
  if (guard < 0) p.push("no step fails with ::error:: on an empty signing key");
  if (guard >= 0 && build >= 0 && guard >= build) {
    p.push("the signing-key guard must come before the build");
  }
  const b = steps[build] ?? "";
  for (const k of [
    "TAURI_SIGNING_PRIVATE_KEY",
    "TAURI_SIGNING_PRIVATE_KEY_PASSWORD",
  ]) {
    if (!new RegExp(`${k}:\\s*\\$\\{\\{\\s*secrets\\.${k}\\s*\\}\\}`).test(b)) {
      p.push(`build step does not pass ${k} from secrets via env`);
    }
  }
  return p;
}

/** 14. Windows PFX, Apple and GPG signing run only when their secrets exist. */
function checkOptionalSigning(release: string): string[] {
  const p: string[] = [];
  const buildSteps = buildStepTexts(release);
  const win = buildSteps.find((s) => /Cert:\\CurrentUser\\My/.test(s));
  if (!win) p.push("no Windows certificate import step");
  else {
    if (!/shell:\s*pwsh/.test(win)) p.push("Windows cert step must use pwsh");
    if (
      !/\$env:WINDOWS_CERTIFICATE\s+-and\s+\$env:WINDOWS_CERTIFICATE_PASSWORD/.test(
        win,
      )
    ) {
      p.push(
        "Windows cert import is not gated on both secrets being non-empty",
      );
    }
    if (!/::warning::Windows installer is not code-signed/.test(win)) {
      p.push("Windows cert step lacks the unsigned warning");
    }
    if (!/GITHUB_ENV/.test(win))
      p.push("Windows thumbprint not written to GITHUB_ENV");
    if (!/Remove-Item/.test(win)) p.push("Windows temp PFX is not removed");
    if (!/if:\s*runner\.os == 'Windows'/.test(win))
      p.push("Windows cert step is not Windows-only");
  }
  const build = buildSteps.find((s) => /pnpm tauri build\b/.test(s)) ?? "";
  for (const k of [
    "APPLE_CERTIFICATE",
    "APPLE_CERTIFICATE_PASSWORD",
    "APPLE_SIGNING_IDENTITY",
    "APPLE_ID",
    "APPLE_PASSWORD",
    "APPLE_TEAM_ID",
  ]) {
    if (
      !new RegExp(
        `^\\s+${k}:\\s*\\$\\{\\{\\s*secrets\\.${k}\\s*\\}\\}`,
        "m",
      ).test(build)
    ) {
      p.push(`build step does not pass ${k} through env`);
    }
  }
  if (
    !/-z "\$APPLE_CERTIFICATE"/.test(build) ||
    !/::warning::/.test(build) ||
    !/--macos-adhoc/.test(build)
  ) {
    p.push("macOS ad-hoc fallback with ::warning:: is missing");
  }
  if (
    !/-z "\$APPLE_CERTIFICATE"[\s\S]*?unset APPLE_CERTIFICATE APPLE_CERTIFICATE_PASSWORD APPLE_SIGNING_IDENTITY/.test(
      build,
    )
  ) {
    p.push("ad-hoc path must unset the empty Apple certificate variables");
  }
  if (
    !/-z "\$APPLE_ID"[\s\S]*?-z "\$APPLE_PASSWORD"[\s\S]*?-z "\$APPLE_TEAM_ID"[\s\S]*?unset APPLE_ID APPLE_PASSWORD APPLE_TEAM_ID/.test(
      build,
    )
  ) {
    p.push("notarization variables must be unset when any of them is empty");
  }
  const publish = stepsOf(jobs(release).get("publish") ?? []).map((s) =>
    s.join("\n"),
  );
  const gpg = publish.find((s) => /GPG_PRIVATE_KEY/.test(s));
  if (!gpg) p.push("no GPG signing step");
  else {
    if (!/\[ -n "\$GPG_PRIVATE_KEY" \]/.test(gpg))
      p.push("GPG signing is not gated on a non-empty key");
    if (!/::warning::/.test(gpg)) p.push("GPG step lacks the unsigned warning");
    if (
      !/--armor --detach-sign/.test(gpg) ||
      !/SHA256SUMS\.txt\.asc/.test(gpg)
    ) {
      p.push("GPG step does not write an armored detached SHA256SUMS.txt.asc");
    }
  }
  return p;
}

/**
 * One signature copy per bundle kind. nsis and appimage use the same command, so
 * each is matched inside its own `case` branch (up to the next `;;`).
 */
const SIG_COPIES: [string, RegExp][] = [
  ["nsis", /\bnsis\)(?:(?!;;)[\s\S])*?cp "\$src\.sig" "dist\/\$asset\.sig"/],
  [
    "appimage",
    /\bappimage\)(?:(?!;;)[\s\S])*?cp "\$src\.sig" "dist\/\$asset\.sig"/,
  ],
  [
    "macOS tarball",
    /cp "\$tarball\.sig" "dist\/\$\{asset%\.dmg\}\.app\.tar\.gz\.sig"/,
  ],
];

/** 15. latest.json and the .sig files are produced, verified and uploaded. */
function checkUpdaterUploads(release: string): string[] {
  const p: string[] = [];
  const cmds = runCommands(release);
  const create = cmds.find((c) => /\bgh release create\b/.test(c)) ?? "";
  if (!/\blatest\.json\b/.test(create)) p.push("latest.json is not uploaded");
  if (!/"\$(\{assets\[@\]\}|assets)"/.test(create)) {
    p.push(
      "gh release create does not upload the asset array (installers and .sig files)",
    );
  }
  if (!cmds.some((c) => /assets=\(Shir_"\$VERSION"_\*\)/.test(c))) {
    p.push("asset glob must cover every Shir_<version>_* file, including .sig");
  }
  const manifest = cmds.find((c) =>
    /release-plan\.mjs\s+updater-manifest\b/.test(c),
  );
  if (!manifest) p.push("no `updater-manifest` invocation");
  else {
    if (
      !/--pub-date\s+"\$pub_date"/.test(manifest) ||
      !/>\s*release-assets\/latest\.json/.test(manifest)
    ) {
      p.push(
        "updater-manifest must write release-assets/latest.json with --pub-date",
      );
    }
  }
  if (
    !cmds.some((c) => /pub_date="\$\(date -u \+%Y-%m-%dT%H:%M:%SZ\)"/.test(c))
  ) {
    p.push("pub_date must come from `date -u +%Y-%m-%dT%H:%M:%SZ`");
  }
  if (!cmds.some((c) => /release-plan\.mjs\s+assets\s+--version/.test(c))) {
    p.push("publish does not verify the downloaded set against `assets`");
  }
  const collect =
    buildStepTexts(release).find((s) => /name:\s*Collect asset/.test(s)) ?? "";
  for (const needle of [
    ".sig",
    "nsis)",
    "appimage)",
    'cp "$dmg"',
    ".app.tar.gz",
  ]) {
    if (!collect.includes(needle))
      p.push(`Collect asset does not handle ${needle}`);
  }
  for (const [name, re] of SIG_COPIES) {
    if (!re.test(collect))
      p.push(`Collect asset does not copy the ${name} .sig`);
  }
  return p;
}

/** ci.yml: the debug-bundle upload stays, skipped only on pull requests. */
function checkCiDebugBundle(ci: string): string[] {
  const step = allSteps(ci).find((s) =>
    /name:\s*Upload debug bundles\b/.test(s.text),
  );
  if (!step) return ["no `Upload debug bundles` step"];
  const p: string[] = [];
  if (!/^\s*if:\s*github\.event_name != 'pull_request'\s*$/m.test(step.text)) {
    p.push(
      "Upload debug bundles lacks `if: github.event_name != 'pull_request'`",
    );
  }
  if (!/uses:\s*actions\/upload-artifact@/.test(step.text)) {
    p.push("Upload debug bundles does not use actions/upload-artifact");
  }
  return p;
}

/** ci.yml: macOS and Windows matrix entries plus a launch smoke without xvfb. */
function checkCiMacos(ci: string): string[] {
  const p: string[] = [];
  const os = /^\s+os:\s*\[(.*)\]\s*$/m.exec(ci)?.[1] ?? "";
  const matrix = os.split(",").map((x) => x.trim());
  for (const runner of ["macos-latest", "windows-latest"]) {
    if (!matrix.includes(runner)) p.push(`ci matrix lacks ${runner}`);
  }
  const step = allSteps(ci).find((s) =>
    /name:\s*Launch smoke \(macOS\)/.test(s.text),
  );
  if (!step) return [...p, "no `Launch smoke (macOS)` step"];
  if (!/^\s*if:\s*runner\.os == 'macOS'\s*$/m.test(step.text)) {
    p.push("macOS smoke is not macOS-only");
  }
  if (
    !/run:\s*scripts\/smoke\/smoke-launch\.sh apps\/desktop\/src-tauri\/target\/debug\/shir\s*$/m.test(
      step.text,
    )
  ) {
    p.push("macOS smoke must run smoke-launch.sh on the debug binary");
  }
  if (/xvfb/.test(step.text)) p.push("macOS smoke must not use xvfb");
  return p;
}

/** 16. The GPG passphrase file is removed by an EXIT trap set before any use. */
function checkGpgPassTrap(release: string): string[] {
  const gpg = allSteps(release).find((s) =>
    /name:\s*Sign checksums with GPG/.test(s.text),
  );
  if (!gpg) return ["no GPG signing step"];
  const cmds = gpg.text.split("\n").map((l) => l.trim());
  const assign = cmds.findIndex((l) => l.startsWith("pass_file="));
  if (assign < 0) return ["no pass_file assignment"];
  const p: string[] = [];
  if (cmds[assign + 1] !== `trap 'rm -f "$pass_file"' EXIT`) {
    p.push("no EXIT trap removing pass_file right after its assignment");
  }
  const trap = cmds.findIndex((l) => /^trap .*\$pass_file.* EXIT$/.test(l));
  const call = cmds.findIndex((l) => /\bgpg\b.*--detach-sign/.test(l));
  if (trap < 0 || call < 0 || trap > call) {
    p.push("the pass_file trap does not precede the gpg signing call");
  }
  return p;
}

/**
 * A `run:` block that writes the step summary must not interpolate
 * attacker-controlled expressions: the event payload, the head ref, inputs or
 * PR text (release-plan.mjs writes the summary itself).
 */
function checkSummaryInjection(yaml: string): string[] {
  return runTexts(yaml)
    .filter((t) => t.includes("GITHUB_STEP_SUMMARY"))
    .filter((t) =>
      // Whole expressions, so a `}` inside one (format('{0}', …)) hides nothing.
      [...t.matchAll(/\$\{\{([\s\S]*?)\}\}/g)].some((m) =>
        /github\.event\b|github\.head_ref\b|\binputs\s*[.[]|pull_request[\w.*]*\.(title|body)/.test(
          m[1] ?? "",
        ),
      ),
    )
    .map((t) => `run block writes event/PR text to the step summary: ${t}`);
}

/** ci.yml: off PRs, macOS bundles `app` only and the other runners are unchanged. */
function checkCiBundles(ci: string): string[] {
  const p: string[] = [];
  const builds = allSteps(ci)
    .map((s) => ({
      cond: /^\s*if:\s*(.+?)\s*$/m.exec(s.text)?.[1],
      run: /^\s*run:\s*(pnpm tauri build\b.*?)\s*$/m.exec(s.text)?.[1],
    }))
    .filter((s) => s.run !== undefined && !s.run.includes("--no-bundle"));
  const want = [
    ["!=", "pnpm tauri build --debug"],
    ["==", "pnpm tauri build --debug --bundles app"],
  ];
  for (const [op, run] of want) {
    const cond = `github.event_name != 'pull_request' && runner.os ${op} 'macOS'`;
    if (!builds.some((b) => b.run === run && b.cond === cond)) {
      p.push(`no \`${run}\` step guarded by \`${cond}\``);
    }
  }
  if (builds.length !== want.length) p.push("unexpected bundling build step");
  const upload = allSteps(ci).find((s) =>
    /name:\s*Upload debug bundles\b/.test(s.text),
  );
  if (
    !/path:\s*\S+\/target\/debug\/bundle\/\*\*\s*$/m.test(upload?.text ?? "")
  ) {
    p.push("debug-bundle upload does not cover target/debug/bundle/**");
  }
  return p;
}

// ---------------------------------------------------------------------------
// synthetic samples (`@{{` stands for the expression opener)
// ---------------------------------------------------------------------------

const y = (s: string): string => s.replaceAll("@{{", "${{");

const GOOD_RELEASE = y(String.raw`name: Release
on:
  workflow_run:
    workflows: [CI]
    types: [completed]
    branches: [main]
permissions:
  contents: read
concurrency:
  group: release
  cancel-in-progress: false
jobs:
  plan:
    if: >-
      github.event.workflow_run.conclusion == 'success' &&
      github.event.workflow_run.event == 'push' &&
      github.event.workflow_run.head_branch == 'main' &&
      github.event.workflow_run.head_repository.full_name == github.repository
    runs-on: ubuntu-22.04
    permissions:
      contents: read
      pull-requests: read
    outputs:
      targets: @{{ steps.targets.outputs.targets }}
    steps:
      - uses: actions/checkout@v7
        with:
          ref: @{{ github.event.workflow_run.head_sha }}
          persist-credentials: false
      - name: Plan release
        id: plan
        run: |
          node scripts/release/release-plan.mjs plan \
            --commits-file c.txt \
            --pulls-dir pulls \
            --tags-file t.txt \
            --merged-tags-file m.txt \
            --head-tags-file h.txt
      - name: Build target list
        id: targets
        run: echo "targets=$(node scripts/release/release-plan.mjs targets)" >> "$GITHUB_OUTPUT"
  build:
    needs: plan
    if: needs.plan.outputs.release == 'true'
    runs-on: @{{ matrix.target.runner }}
    permissions:
      contents: read
    strategy:
      matrix:
        target: @{{ fromJSON(needs.plan.outputs.targets) }}
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false
      - name: Assert host architecture
        env:
          EXPECTED_TRIPLE: @{{ matrix.target.hostTriple }}
        run: |
          host="$(rustc -vV | sed -n 's/^host: //p')"
          if [ "$host" != "$EXPECTED_TRIPLE" ]; then
            exit 1
          fi
      - name: Require updater signing key
        env:
          TAURI_SIGNING_PRIVATE_KEY: @{{ secrets.TAURI_SIGNING_PRIVATE_KEY }}
        run: |
          if [ -z "$TAURI_SIGNING_PRIVATE_KEY" ]; then
            echo "::error::TAURI_SIGNING_PRIVATE_KEY is not set"
            exit 1
          fi
      - name: Import Windows code-signing certificate
        if: runner.os == 'Windows'
        shell: pwsh
        env:
          WINDOWS_CERTIFICATE: @{{ secrets.WINDOWS_CERTIFICATE }}
          WINDOWS_CERTIFICATE_PASSWORD: @{{ secrets.WINDOWS_CERTIFICATE_PASSWORD }}
        run: |
          if ($env:WINDOWS_CERTIFICATE -and $env:WINDOWS_CERTIFICATE_PASSWORD) {
            Import-PfxCertificate -FilePath p.pfx -CertStoreLocation Cert:\CurrentUser\My
            "T=1" | Out-File -FilePath $env:GITHUB_ENV -Append
            Remove-Item p.pfx
          } else {
            Write-Host '::warning::Windows installer is not code-signed (WINDOWS_CERTIFICATE not set)'
          }
      - name: Build bundle
        env:
          VERSION: @{{ needs.plan.outputs.version }}
          TAURI_TARGET: @{{ matrix.target.tauriTarget }}
          TAURI_SIGNING_PRIVATE_KEY: @{{ secrets.TAURI_SIGNING_PRIVATE_KEY }}
          TAURI_SIGNING_PRIVATE_KEY_PASSWORD: @{{ secrets.TAURI_SIGNING_PRIVATE_KEY_PASSWORD }}
          APPLE_CERTIFICATE: @{{ secrets.APPLE_CERTIFICATE }}
          APPLE_CERTIFICATE_PASSWORD: @{{ secrets.APPLE_CERTIFICATE_PASSWORD }}
          APPLE_SIGNING_IDENTITY: @{{ secrets.APPLE_SIGNING_IDENTITY }}
          APPLE_ID: @{{ secrets.APPLE_ID }}
          APPLE_PASSWORD: @{{ secrets.APPLE_PASSWORD }}
          APPLE_TEAM_ID: @{{ secrets.APPLE_TEAM_ID }}
        run: |
          flags=""
          if [ "$RUNNER_OS" = "macOS" ] && [ -z "$APPLE_CERTIFICATE" ]; then
            echo "::warning::macOS app is not code-signed"
            flags="--macos-adhoc"
            unset APPLE_CERTIFICATE APPLE_CERTIFICATE_PASSWORD APPLE_SIGNING_IDENTITY
          fi
          if [ -z "$APPLE_ID" ] || [ -z "$APPLE_PASSWORD" ] || [ -z "$APPLE_TEAM_ID" ]; then
            unset APPLE_ID APPLE_PASSWORD APPLE_TEAM_ID
          fi
          node scripts/release/release-plan.mjs version-config --version "$VERSION" --out v.json $flags
          if [ -n "$TAURI_TARGET" ]; then
            pnpm tauri build --bundles "$BUNDLE" --config v.json --target "$TAURI_TARGET"
          else
            pnpm tauri build --bundles "$BUNDLE" --config v.json
          fi
      - name: Collect asset
        run: |
          asset="$(node scripts/release/release-plan.mjs asset-name --target "$T" --version "$V")"
          case "$BUNDLE" in
            nsis) cp "$src" "dist/$asset" && cp "$src.sig" "dist/$asset.sig" ;;
            appimage) cp "$src" "dist/$asset" && cp "$src.sig" "dist/$asset.sig" ;;
            app,dmg) cp "$dmg" "dist/$asset" && cp "$tarball.sig" "dist/${"$"}{asset%.dmg}.app.tar.gz.sig" ;;
          esac
  publish:
    needs: [plan, build]
    if: needs.plan.outputs.release == 'true'
    permissions:
      contents: write
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false
      - name: Checksums
        run: |
          node scripts/release/release-plan.mjs assets --version "$V" | sort > wanted.txt
          sha256sum a b > SHA256SUMS.txt
          pub_date="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
          node scripts/release/release-plan.mjs updater-manifest --version "$V" --dir release-assets --tag "$TAG" --pub-date "$pub_date" > release-assets/latest.json
          node scripts/release/release-plan.mjs notes --version "$V" --sums-file SHA256SUMS.txt > notes.md
      - name: Sign checksums with GPG
        env:
          GPG_PRIVATE_KEY: @{{ secrets.GPG_PRIVATE_KEY }}
        run: |
          if [ -n "$GPG_PRIVATE_KEY" ]; then
            pass_file="$RUNNER_TEMP/gpg-pass"
            trap 'rm -f "$pass_file"' EXIT
            printf '%s' "$GPG_PASSPHRASE" > "$pass_file"
            gpg --armor --detach-sign --output SHA256SUMS.txt.asc SHA256SUMS.txt
          else
            echo "::warning::SHA256SUMS.txt is not GPG-signed"
          fi
      - name: Create release
        run: |
          assets=(Shir_"$VERSION"_*)
          gh release create "$TAG" "$assets" latest.json SHA256SUMS.txt $ASC \
            --target "$SHA" \
            --notes-file notes.md \
            --generate-notes \
            --latest
`);

/** Replace `from` with `to`; throws when `from` is absent so a TP cannot go vacuous. */
function mutate(text: string, from: string, to: string): string {
  if (!text.includes(from))
    throw new Error(`mutation target not found: ${from}`);
  return text.replace(from, to);
}

type Check = (yaml: string) => string[];
type Mutation = [name: string, from: string, to: string];

function describeCheck(
  title: string,
  check: Check,
  mutations: Mutation[],
  real: () => string = () => read(RELEASE),
): void {
  describe(title, () => {
    it("passes on the real file", () => {
      expect(check(real())).toEqual([]);
    });
    it("passes on the minimal good sample (true negative)", () => {
      expect(check(GOOD_RELEASE)).toEqual([]);
    });
    it.each(mutations)("flags %s (true positive)", (_name, from, to) => {
      expect(
        check(mutate(GOOD_RELEASE, y(from), y(to))).length,
      ).toBeGreaterThan(0);
    });
  });
}

// ---------------------------------------------------------------------------

describe("release.yml contract", () => {
  const release = read(RELEASE);
  const ciName = /^name:\s*(.+?)\s*$/m.exec(read(CI))?.[1] ?? "";

  it("reads the CI workflow name from ci.yml", () => {
    expect(ciName).toBe("CI");
  });

  describe("1. trigger", () => {
    it("passes on the real file", () => {
      expect(checkTrigger(release, ciName)).toEqual([]);
    });
    it("passes on the good sample (true negative)", () => {
      expect(checkTrigger(GOOD_RELEASE, "CI")).toEqual([]);
    });
    it.each<Mutation>([
      [
        "an added push trigger",
        "on:\n  workflow_run:",
        "on:\n  push:\n    branches: [main]\n  workflow_run:",
      ],
      [
        "workflow_dispatch",
        "on:\n  workflow_run:",
        "on:\n  workflow_dispatch:\n  workflow_run:",
      ],
      [
        "pull_request",
        "on:\n  workflow_run:",
        "on:\n  pull_request:\n  workflow_run:",
      ],
      ["another workflow name", "workflows: [CI]", "workflows: [Build]"],
      ["other types", "types: [completed]", "types: [requested]"],
      ["other branches", "branches: [main]", "branches: [main, dev]"],
    ])("flags %s (true positive)", (_n, from, to) => {
      expect(
        checkTrigger(mutate(GOOD_RELEASE, from, to), "CI").length,
      ).toBeGreaterThan(0);
    });
    it("flags a workflow name that differs from ci.yml's name", () => {
      expect(checkTrigger(GOOD_RELEASE, "Other").length).toBeGreaterThan(0);
    });
    it("flags the inline `on: push` form", () => {
      expect(checkTrigger("name: R\non: push\njobs:\n", "CI")).not.toEqual([]);
    });
  });

  describeCheck("2. gate condition", checkGate, [
    [
      "a missing conclusion clause",
      "github.event.workflow_run.conclusion == 'success' &&\n      ",
      "",
    ],
    [
      "a missing event clause",
      "github.event.workflow_run.event == 'push'",
      "true",
    ],
    [
      "a missing branch clause",
      "github.event.workflow_run.head_branch == 'main'",
      "true",
    ],
    [
      "a missing fork guard",
      "github.event.workflow_run.head_repository.full_name == github.repository",
      "true",
    ],
    [
      "an ungated build job",
      "    needs: plan\n    if: needs.plan.outputs.release == 'true'",
      "    needs: plan",
    ],
  ]);

  describeCheck("3. concurrency", checkConcurrency, [
    [
      "cancel-in-progress: true",
      "cancel-in-progress: false",
      "cancel-in-progress: true",
    ],
    ["a missing group", "  group: release\n", ""],
  ]);

  it("3b. flags cancel-in-progress: true substituted into the real file (mutation)", () => {
    const mutated = mutate(
      release,
      "cancel-in-progress: false",
      "cancel-in-progress: true",
    );
    expect(checkConcurrency(mutated)).toEqual([
      "concurrency cancel-in-progress must be false",
    ]);
  });

  describeCheck("4. permissions", checkPermissions, [
    [
      "a top-level write",
      "permissions:\n  contents: read\nconcurrency",
      "permissions:\n  contents: write\nconcurrency",
    ],
    [
      "write-all at the top",
      "permissions:\n  contents: read\nconcurrency",
      "permissions: write-all\nconcurrency",
    ],
    [
      "contents: write on the build job",
      "    permissions:\n      contents: read\n    strategy",
      "    permissions:\n      contents: write\n    strategy",
    ],
    [
      "an extra grant on the publish job",
      "      contents: write\n",
      "      contents: write\n      id-token: write\n",
    ],
    [
      "pull-requests: write on the plan job",
      "pull-requests: read",
      "pull-requests: write",
    ],
    [
      "an extra grant on the build job",
      "    permissions:\n      contents: read\n    strategy",
      "    permissions:\n      contents: read\n      actions: read\n    strategy",
    ],
    [
      "a publish job without contents: write",
      "      contents: write\n",
      "      contents: read\n",
    ],
  ]);

  describeCheck("5. script delegation and matrix", checkScriptDelegation, [
    ["a missing --commits-file", "--commits-file c.txt", "--other c.txt"],
    ["a missing --pulls-dir", "--pulls-dir pulls", "--other pulls"],
    [
      "a missing --merged-tags-file",
      "--merged-tags-file m.txt",
      "--other m.txt",
    ],
    ["a missing --head-tags-file", "--head-tags-file h.txt", "--other h.txt"],
    [
      "a missing targets command",
      "release-plan.mjs targets",
      "release-plan.mjs list",
    ],
    [
      "a missing version-config command",
      "release-plan.mjs version-config",
      "release-plan.mjs other",
    ],
    [
      "a missing asset-name command",
      "release-plan.mjs asset-name",
      "release-plan.mjs other",
    ],
    [
      "notes without --sums-file",
      "--sums-file SHA256SUMS.txt",
      "--other SHA256SUMS.txt",
    ],
    [
      "a hard-coded matrix",
      "target: @{{ fromJSON(needs.plan.outputs.targets) }}",
      "target:\n          - runner: ubuntu-22.04",
    ],
    [
      "a matrix include list",
      "      matrix:\n",
      "      matrix:\n        include:\n          - os: x\n",
    ],
    [
      "a missing targets output",
      "      targets: @{{ steps.targets.outputs.targets }}",
      "      other: x",
    ],
  ]);

  describe("6. TARGETS from release-plan.mjs", () => {
    it("are exactly the five native targets", () => {
      expect(checkTargets(TARGETS)).toEqual([]);
      expect(
        TARGETS.map((t) => `${t.runner}|${t.bundle}|${t.hostTriple}`).sort(),
      ).toEqual(
        [
          "ubuntu-22.04|appimage|x86_64-unknown-linux-gnu",
          "ubuntu-22.04-arm|appimage|aarch64-unknown-linux-gnu",
          "windows-11-arm|nsis|aarch64-pc-windows-msvc",
          "windows-latest|nsis|x86_64-pc-windows-msvc",
          "macos-latest|app,dmg|aarch64-apple-darwin",
        ].sort(),
      );
      const mac = TARGETS.find((t) => t.os === "macos");
      expect(mac?.tauriTarget).toBe("universal-apple-darwin");
    });
    it("flags a missing target, a wrong triple, bundle, runner and macOS entry (true positives)", () => {
      const list = TARGETS.map((t) => ({ ...t }));
      expect(checkTargets(list.slice(1)).length).toBeGreaterThan(0);
      expect(checkTargets(list.slice(0, 4)).length).toBeGreaterThan(0);
      expect(
        checkTargets(
          list.map((t, i) =>
            i === 0 ? { ...t, hostTriple: "x86_64-apple-darwin" } : t,
          ),
        ).length,
      ).toBeGreaterThan(0);
      expect(
        checkTargets(list.map((t) => ({ ...t, bundle: "msi" }))).length,
      ).toBeGreaterThan(0);
      expect(
        checkTargets(
          list.map((t, i) => (i === 0 ? { ...t, runner: "macos-13" } : t)),
        ).length,
      ).toBeGreaterThan(0);
      expect(
        checkTargets(
          list.map((t) => (t.os === "macos" ? { ...t, tauriTarget: null } : t)),
        ).length,
      ).toBeGreaterThan(0);
      expect(
        checkTargets(
          list.map((t, i) =>
            i === 0 ? { ...t, tauriTarget: "x86_64-pc-windows-msvc" } : t,
          ),
        ).length,
      ).toBeGreaterThan(0);
      expect(
        checkTargets(
          list.map((t) =>
            t.os === "macos"
              ? { ...t, rustTargets: ["aarch64-apple-darwin"] }
              : t,
          ),
        ).length,
      ).toBeGreaterThan(0);
    });
  });

  describeCheck("7. architecture guard and build step", checkBuildSteps, [
    ["a missing guard", "rustc -vV", "rustc --version"],
    [
      "a guard without the expected triple",
      "matrix.target.hostTriple",
      "matrix.target.id",
    ],
    [
      "a guard that never fails",
      "            exit 1\n",
      "            echo mismatch\n",
    ],
    [
      "--debug on the build",
      '--bundles "$BUNDLE"',
      '--bundles "$BUNDLE" --debug',
    ],
    [
      "--target on the build",
      '--bundles "$BUNDLE"',
      '--bundles "$BUNDLE" --target x',
    ],
    [
      "--target from a literal instead of the TAURI_TARGET env",
      '--target "$TAURI_TARGET"',
      "--target universal-apple-darwin",
    ],
    [
      "--target without the non-empty guard",
      'if [ -n "$TAURI_TARGET" ]; then',
      "if true; then",
    ],
    [
      "TAURI_TARGET not from the matrix",
      "TAURI_TARGET: @{{ matrix.target.tauriTarget }}",
      "TAURI_TARGET: universal-apple-darwin",
    ],
    ["a build without --config", " --config v.json", ""],
    ["a build without --bundles", '--bundles "$BUNDLE" ', ""],
    [
      "a guard after the build",
      "      - name: Assert host architecture",
      "      - name: Build bundle early\n        run: pnpm tauri build --bundles x --config y\n      - name: Assert host architecture",
    ],
  ]);

  describe("8. no ${{ }} inside run:", () => {
    const TN = y(String.raw`jobs:
  a:
    if: @{{ github.event_name == 'push' }}
    runs-on: @{{ matrix.os }}
    steps:
      - uses: actions/checkout@v7
        with:
          ref: @{{ github.sha }}
      - name: ok
        env:
          REASON: @{{ steps.plan.outputs.reason }}
        run: |
          echo "$REASON"
      - run: echo "$BRANCH"
        env:
          BRANCH: @{{ github.head_ref }}
      - name: folded
        run: >
          echo "$REASON"
        if: @{{ always() }}
`);
    it("passes on the real file", () => {
      expect(checkRunInterpolation(release)).toEqual([]);
    });
    it("passes on a sample with expressions only in if/env/with/runs-on (true negative)", () => {
      expect(checkRunInterpolation(TN)).toEqual([]);
    });
    it.each<[string, string]>([
      [
        "a block-scalar body",
        y(
          `jobs:\n  a:\n    steps:\n      - name: x\n        run: |\n          set -e\n          echo "@{{ steps.plan.outputs.reason }}"\n`,
        ),
      ],
      [
        "an inline `- run:`",
        y(
          `jobs:\n  a:\n    steps:\n      - run: echo @{{ github.event.workflow_run.head_branch }}\n`,
        ),
      ],
      [
        "an inline `run:` key",
        y(
          `jobs:\n  a:\n    steps:\n      - name: x\n        run: echo @{{ github.sha }}\n`,
        ),
      ],
      [
        "a folded block",
        y(
          `jobs:\n  a:\n    steps:\n      - name: x\n        run: >\n          echo @{{ needs.plan.outputs.tag }}\n`,
        ),
      ],
      [
        "a continuation line of a multi-line plain scalar (note N-g)",
        y(
          `jobs:\n  a:\n    steps:\n      - name: x\n        run: echo one\n          two @{{ github.sha }}\n`,
        ),
      ],
      [
        "a continuation line after an inline `- run:` (note N-g)",
        y(
          `jobs:\n  a:\n    steps:\n      - run: echo one\n          two @{{ github.sha }}\n`,
        ),
      ],
    ])("flags %s (true positive)", (_n, sample) => {
      expect(checkRunInterpolation(sample).length).toBeGreaterThan(0);
    });
    it("stops at the next key, so a sibling env expression is not flagged", () => {
      const sample = y(
        `jobs:\n  a:\n    steps:\n      - run: echo one\n        env:\n          X: @{{ github.sha }}\n`,
      );
      expect(checkRunInterpolation(sample)).toEqual([]);
    });
    it("reports the offending line number", () => {
      const sample = y(`a:\n  - run: |\n      echo @{{ x }}\n`);
      expect(checkRunInterpolation(sample)).toEqual(["line 3: echo ${{ x }}"]);
    });
    it("flags an interpolation injected into the real file's run block (mutation)", () => {
      const mutated = mutate(
        release,
        '          set -euo pipefail\n          inputs="$RUNNER_TEMP/release-inputs"\n          node scripts',
        y(
          '          set -euo pipefail\n          echo "@{{ steps.plan.outputs.reason }}"\n          inputs="$RUNNER_TEMP/release-inputs"\n          node scripts',
        ),
      );
      expect(checkRunInterpolation(mutated).length).toBe(1);
    });
  });

  describeCheck("9. publish command", checkPublish, [
    ["a missing --target", '            --target "$SHA" \\\n', ""],
    ["a missing --generate-notes", "            --generate-notes \\\n", ""],
    ["a missing --latest", " \\\n            --latest", ""],
    ["a missing --notes-file", "            --notes-file notes.md \\\n", ""],
    [
      "SHA256SUMS.txt not uploaded",
      "latest.json SHA256SUMS.txt $ASC",
      "latest.json $ASC",
    ],
    [
      "notes without checksums",
      "--sums-file SHA256SUMS.txt > notes.md",
      "> notes.md",
    ],
    ["notes written elsewhere", "> notes.md", "> body.md"],
    ["no checksum file written", "sha256sum a b > SHA256SUMS.txt", "echo skip"],
  ]);

  describeCheck("10. checkout credentials", checkCheckout, [
    [
      "a checkout that keeps credentials",
      "      - uses: actions/checkout@v7\n        with:\n          persist-credentials: false\n      - name: Checksums",
      "      - uses: actions/checkout@v7\n      - name: Checksums",
    ],
    [
      "persist-credentials: true",
      "persist-credentials: false\n      - name: Assert",
      "persist-credentials: true\n      - name: Assert",
    ],
  ]);

  describeCheck("12. secrets only inside step env maps", checkSecretsInEnv, [
    [
      "a secret in a run command",
      'echo "::error::TAURI_SIGNING_PRIVATE_KEY is not set"',
      'echo "@{{ secrets.TAURI_SIGNING_PRIVATE_KEY }}"',
    ],
    [
      "a secret in a with: input",
      "      - name: Checksums\n",
      "      - name: Checksums\n        with:\n          key: @{{ secrets.GPG_PRIVATE_KEY }}\n",
    ],
    [
      "a secret in an if: condition",
      "        if: runner.os == 'Windows'",
      "        if: @{{ secrets.WINDOWS_CERTIFICATE != '' }}",
    ],
    [
      "a secret in a job-level env",
      "    permissions:\n      contents: read\n    strategy",
      "    env:\n      K: @{{ secrets.TAURI_SIGNING_PRIVATE_KEY }}\n    permissions:\n      contents: read\n    strategy",
    ],
  ]);

  describeCheck("13. empty updater key fails the build", checkSigningKey, [
    [
      "a guard that no longer tests the key",
      '[ -z "$TAURI_SIGNING_PRIVATE_KEY" ]',
      '[ -z "$OTHER" ]',
    ],
    [
      "a guard that only warns",
      "::error::TAURI_SIGNING",
      "::warning::TAURI_SIGNING",
    ],
    [
      "a missing key password in the build env",
      "          TAURI_SIGNING_PRIVATE_KEY_PASSWORD: @{{ secrets.TAURI_SIGNING_PRIVATE_KEY_PASSWORD }}\n",
      "",
    ],
    [
      "a guard placed after the build",
      "      - name: Require updater signing key",
      "      - name: Build early\n        run: pnpm tauri build --bundles x --config y\n      - name: Require updater signing key",
    ],
  ]);

  describeCheck(
    "14. Windows, Apple and GPG signing are gated",
    checkOptionalSigning,
    [
      [
        "an ungated Windows import",
        "$env:WINDOWS_CERTIFICATE -and $env:WINDOWS_CERTIFICATE_PASSWORD",
        "$true",
      ],
      [
        "a missing Windows warning",
        "::warning::Windows installer is not code-signed",
        "::info::Windows",
      ],
      ["a Windows PFX left on disk", "Remove-Item p.pfx", "Write-Host kept"],
      [
        "a Windows step on every OS",
        "if: runner.os == 'Windows'",
        "if: always()",
      ],
      [
        "a missing Apple secret",
        "          APPLE_TEAM_ID: @{{ secrets.APPLE_TEAM_ID }}\n",
        "",
      ],
      [
        "a missing certificate unset",
        "unset APPLE_CERTIFICATE APPLE_CERTIFICATE_PASSWORD APPLE_SIGNING_IDENTITY",
        "true",
      ],
      [
        "a missing notarization unset",
        "unset APPLE_ID APPLE_PASSWORD APPLE_TEAM_ID",
        "true",
      ],
      ["no ad-hoc fallback", 'flags="--macos-adhoc"', 'flags=""'],
      ["an ungated GPG step", '[ -n "$GPG_PRIVATE_KEY" ]', "true"],
      [
        "a missing GPG warning",
        "::warning::SHA256SUMS.txt is not GPG-signed",
        "::info::skip",
      ],
      ["a non-armored signature", "--armor --detach-sign", "--detach-sign"],
    ],
  );

  describeCheck("15. latest.json and .sig files", checkUpdaterUploads, [
    [
      "latest.json not uploaded",
      "latest.json SHA256SUMS.txt",
      "SHA256SUMS.txt",
    ],
    ["no manifest generation", "updater-manifest", "other-command"],
    ["a pub date that is not UTC ISO", "date -u +%Y-%m-%dT%H:%M:%SZ", "date"],
    [
      "no asset-set verification",
      "release-plan.mjs assets --version",
      "release-plan.mjs list --version",
    ],
    [
      "a collect step that drops .sig files",
      ' && cp "$src.sig" "dist/$asset.sig"',
      "",
    ],
    ["a collect step without the dmg", 'cp "$dmg" "dist/$asset" && ', ""],
    [
      "a missing nsis .sig copy",
      'nsis) cp "$src" "dist/$asset" && cp "$src.sig" "dist/$asset.sig"',
      'nsis) cp "$src" "dist/$asset"',
    ],
    [
      "a missing appimage .sig copy",
      'appimage) cp "$src" "dist/$asset" && cp "$src.sig" "dist/$asset.sig"',
      'appimage) cp "$src" "dist/$asset"',
    ],
    [
      "a missing tarball .sig copy",
      ' && cp "$tarball.sig" "dist/${asset%.dmg}.app.tar.gz.sig"',
      "",
    ],
  ]);

  it("15b. flags the tarball .sig line deleted from the real file", () => {
    const line =
      '              cp "$tarball.sig" "dist/${asset%.dmg}.app.tar.gz.sig"\n';
    expect(checkUpdaterUploads(mutate(release, line, ""))).toEqual([
      "Collect asset does not copy the macOS tarball .sig",
    ]);
  });

  describeCheck("16. GPG passphrase file trap", checkGpgPassTrap, [
    ["a removed trap", `            trap 'rm -f "$pass_file"' EXIT\n`, ""],
    [
      "a trap set after the gpg call",
      `            trap 'rm -f "$pass_file"' EXIT\n            printf '%s' "$GPG_PASSPHRASE" > "$pass_file"\n            gpg --armor --detach-sign --output SHA256SUMS.txt.asc SHA256SUMS.txt\n`,
      `            printf '%s' "$GPG_PASSPHRASE" > "$pass_file"\n            gpg --armor --detach-sign --output SHA256SUMS.txt.asc SHA256SUMS.txt\n            trap 'rm -f "$pass_file"' EXIT\n`,
    ],
  ]);

  describe("11. pnpm scripts resolve", () => {
    it("passes on the real file and sees the root tauri script", () => {
      expect(checkPnpmScripts(release)).toEqual([]);
      expect(pnpmPairs(runCommands(release))).toContain("root tauri");
    });
    it("passes on the good sample (true negative)", () => {
      expect(checkPnpmScripts(GOOD_RELEASE)).toEqual([]);
    });
    it("flags a missing root script and a missing workspace script (true positives)", () => {
      expect(
        checkPnpmScripts("steps:\n  - run: pnpm nonexistent-gate\n"),
      ).toEqual(["pnpm script does not resolve: root nonexistent-gate"]);
      expect(
        checkPnpmScripts(
          "steps:\n  - run: |\n      pnpm --filter desktop bogus\n      pnpm install\n",
        ),
      ).toEqual(["pnpm script does not resolve: desktop bogus"]);
    });
    it("resolves a real workspace script and ignores builtins/exec", () => {
      expect(
        checkPnpmScripts(
          "steps:\n  - run: pnpm --filter chord-render test:bidi\n  - run: pnpm --filter chord-render exec playwright install\n",
        ),
      ).toEqual([]);
    });
  });
});

describe("step summaries never interpolate event or PR text", () => {
  const workflows = [CI, RELEASE, PAGES];
  const step = (run: string): string =>
    y(`jobs:\n  a:\n    steps:\n      - run: |\n          ${run}\n`);

  it.each(workflows)("%s is clean and writes no summary in run:", (file) => {
    const text = read(file);
    expect(checkSummaryInjection(text)).toEqual([]);
    // release-plan.mjs stays the only summary writer.
    expect(
      runTexts(text).filter((t) => t.includes("GITHUB_STEP_SUMMARY")),
    ).toEqual([]);
  });
  it("passes a summary of fixed text (true negative)", () => {
    expect(
      checkSummaryInjection(step('echo "ok" >> "$GITHUB_STEP_SUMMARY"')),
    ).toEqual([]);
  });
  it.each([
    "@{{ github.event.pull_request.title }}",
    "@{{ github.event.pull_request.body }}",
    "@{{ github.event.head_commit.message }}",
    "@{{ env.pull_request.title }}",
    "@{{ github.head_ref }}",
    "@{{ inputs.version }}",
  ])("flags %s written to the summary (true positive)", (expr) => {
    expect(
      checkSummaryInjection(step(`echo "${expr}" >> "$GITHUB_STEP_SUMMARY"`))
        .length,
    ).toBe(1);
  });
  it("flags the injected line in the real release.yml", () => {
    const anchor = "          ls -l dist\n";
    const injected = y(
      '          echo "@{{ github.event.pull_request.title }}" >> "$GITHUB_STEP_SUMMARY"\n',
    );
    expect(
      checkSummaryInjection(mutate(read(RELEASE), anchor, anchor + injected))
        .length,
    ).toBe(1);
  });
});

describe("ci.yml checkout credentials", () => {
  const ci = read(CI);

  it("passes on the real file", () => {
    expect(checkCheckout(ci)).toEqual([]);
  });
  it("flags the removed persist-credentials (true positive)", () => {
    const mutated = mutate(
      ci,
      "        with:\n          persist-credentials: false\n",
      "",
    );
    expect(checkCheckout(mutated)).toEqual([
      "build-test: checkout without persist-credentials: false",
    ]);
  });
});

describe("ci.yml debug build bundles", () => {
  const ci = read(CI);

  it("passes on the real file", () => {
    expect(checkCiBundles(ci)).toEqual([]);
  });
  it.each<Mutation>([
    ["macOS without --bundles app", " --bundles app", ""],
    ["macOS bundling dmg too", "--bundles app", "--bundles app,dmg"],
    [
      "an unguarded macOS step",
      "github.event_name != 'pull_request' && runner.os == 'macOS'",
      "github.event_name != 'pull_request'",
    ],
    ["the plain build also running on macOS", " && runner.os != 'macOS'", ""],
    [
      "Linux/Windows limited to app",
      "run: pnpm tauri build --debug\n",
      "run: pnpm tauri build --debug --bundles app\n",
    ],
    [
      "an upload path that misses the bundles",
      "target/debug/bundle/**",
      "target/debug/bundle/dmg/**",
    ],
  ])("flags %s (true positive)", (_n, from, to) => {
    expect(checkCiBundles(mutate(ci, from, to)).length).toBeGreaterThan(0);
  });
});

describe("ci.yml debug-bundle upload", () => {
  const ci = read(CI);
  const GOOD_CI = [
    "name: CI",
    "jobs:",
    "  build:",
    "    steps:",
    "      - name: Upload debug bundles",
    "        if: github.event_name != 'pull_request'",
    "        uses: actions/upload-artifact@v7",
    "        with:",
    "          name: bundles",
    "",
  ].join("\n");

  it("passes on the real file", () => {
    expect(checkCiDebugBundle(ci)).toEqual([]);
  });
  it("passes on the good sample (true negative)", () => {
    expect(checkCiDebugBundle(GOOD_CI)).toEqual([]);
  });
  it.each<Mutation>([
    ["a removed step", "Upload debug bundles", "Upload something else"],
    [
      "a removed if guard",
      "        if: github.event_name != 'pull_request'\n",
      "",
    ],
    ["a changed if guard", "!= 'pull_request'", "== 'pull_request'"],
    ["a different action", "actions/upload-artifact@v7", "actions/cache@v4"],
  ])("flags %s (true positive)", (_n, from, to) => {
    expect(
      checkCiDebugBundle(mutate(GOOD_CI, from, to)).length,
    ).toBeGreaterThan(0);
  });
});

describe("ci.yml macOS job", () => {
  const ci = read(CI);
  const GOOD_CI = [
    "name: CI",
    "jobs:",
    "  build-test:",
    "    strategy:",
    "      matrix:",
    "        os: [ubuntu-22.04, windows-latest, macos-latest]",
    "    steps:",
    "      - name: Launch smoke (macOS)",
    "        if: runner.os == 'macOS'",
    "        run: scripts/smoke/smoke-launch.sh apps/desktop/src-tauri/target/debug/shir",
    "",
  ].join("\n");

  it("passes on the real file", () => {
    expect(checkCiMacos(ci)).toEqual([]);
  });
  it("keeps Linux and Windows-only steps guarded", () => {
    expect(ci).toMatch(
      /Install Linux dependencies\n\s+if: runner\.os == 'Linux'/,
    );
    expect(ci).toMatch(
      /Launch smoke \(Windows\)\n\s+if: runner\.os == 'Windows'/,
    );
  });
  it("passes on the good sample (true negative)", () => {
    expect(checkCiMacos(GOOD_CI)).toEqual([]);
  });
  it.each<Mutation>([
    ["a matrix without macOS", ", macos-latest", ""],
    ["a matrix without Windows", "windows-latest, ", ""],
    ["a removed smoke step", "Launch smoke (macOS)", "Other step"],
    ["an unguarded smoke", "        if: runner.os == 'macOS'\n", ""],
    [
      "a Windows-guarded smoke",
      "runner.os == 'macOS'",
      "runner.os == 'Windows'",
    ],
    ["xvfb on macOS", "run: scripts/smoke", "run: xvfb-run -a scripts/smoke"],
    ["a different binary", "target/debug/shir", "target/release/shir"],
  ])("flags %s (true positive)", (_n, from, to) => {
    expect(checkCiMacos(mutate(GOOD_CI, from, to)).length).toBeGreaterThan(0);
  });
});
