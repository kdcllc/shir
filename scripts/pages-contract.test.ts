// G13 contract: .github/workflows/pages.yml (triggers, success guard, least
// privilege, pinned action majors, persist-credentials, site build command,
// upload path, concurrency, no expression interpolation in `run:`). Every check
// is a pure helper `(yamlText) => string[]` of problems, asserted empty on the
// real file, empty on a good sample (true negative) and non-empty on mutations
// of that sample (true positives). No YAML library: line/regex parsing.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const read = (rel: string): string =>
  readFileSync(path.join(repoRoot, rel), "utf8");
const PAGES = ".github/workflows/pages.yml";

const indentOf = (l: string): number => /^ */.exec(l)?.[0].length ?? 0;
const lines = (t: string): string[] => t.split(/\r?\n/);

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
  let name: string | undefined;
  for (const l of topKey(yaml, "jobs")?.body ?? []) {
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

function stepsOf(job: string[]): string[][] {
  const out: string[][] = [];
  for (const l of jobKey(job, "steps")?.body ?? []) {
    if (/^ {6}- /.test(l)) out.push([l]);
    else if (l.trim() !== "") out.at(-1)?.push(l);
  }
  return out;
}

const allSteps = (yaml: string): { job: string; text: string }[] =>
  [...jobs(yaml)].flatMap(([job, jl]) =>
    stepsOf(jl).map((s) => ({ job, text: s.join("\n") })),
  );

/** Flow-sequence value `[a, b]` -> items; undefined when not a flow sequence. */
function flowList(value: string | undefined): string[] | undefined {
  const m = /^\[(.*)\]$/.exec((value ?? "").trim());
  if (!m) return undefined;
  return (m[1] ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s !== "");
}

/** A list value, as a flow sequence `[a, b]` or a block of `- item` lines. */
function listOf(key: Key | undefined): string[] | undefined {
  if (!key) return undefined;
  if (key.value !== "") return flowList(key.value);
  const folded = key.body.map((l) => l.trim()).join(" ");
  if (folded.startsWith("[")) return flowList(folded);
  return key.body
    .map((l) => /^\s*-\s+(.*)$/.exec(l)?.[1]?.trim())
    .filter((v): v is string => v !== undefined);
}

/** `key: value` pairs of a simple mapping body. */
function mapOf(key: Key | undefined): Record<string, string> | undefined {
  if (!key) return undefined;
  const out: Record<string, string> = {};
  for (const l of key.body) {
    const m = /^\s+([\w-]+):\s*(.*)$/.exec(l);
    if (m) out[m[1] ?? ""] = (m[2] ?? "").trim();
  }
  return out;
}

/** Every `run:` value (inline, `- run:`, block/continuation lines) as joined lines. */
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

// ---------------------------------------------------------------------------
// checks
// ---------------------------------------------------------------------------

/** 1. Triggers: push to main with the path filter, workflow_run [Release] completed, dispatch. */
function checkTriggers(yaml: string): string[] {
  const p: string[] = [];
  const on = topKey(yaml, "on");
  if (!on || on.value !== "") return ["no top-level `on:` mapping"];
  const keys = on.body.flatMap((l) => {
    const m = /^ {2}([\w-]+):/.exec(l);
    return m ? [m[1] ?? ""] : [];
  });
  if (keys.join(",") !== "push,workflow_run,workflow_dispatch") {
    p.push(
      `triggers must be push, workflow_run, workflow_dispatch; got [${keys.join(", ")}]`,
    );
  }
  const push = keyAt(on.body, "push", 2);
  if (
    flowList(keyAt(push?.body ?? [], "branches", 4)?.value)?.join(",") !==
    "main"
  ) {
    p.push("push must be limited to branches [main]");
  }
  const paths = listOf(keyAt(push?.body ?? [], "paths", 4));
  const want = [
    "apps/site/**",
    "packages/**",
    "pnpm-lock.yaml",
    ".github/workflows/pages.yml",
  ];
  if (paths?.join(",") !== want.join(",")) {
    p.push(`push paths must be [${want.join(", ")}], got ${String(paths)}`);
  }
  const wr = keyAt(on.body, "workflow_run", 2);
  if (
    flowList(keyAt(wr?.body ?? [], "workflows", 4)?.value)?.join(",") !==
    "Release"
  ) {
    p.push("workflow_run must watch workflows [Release]");
  }
  if (
    flowList(keyAt(wr?.body ?? [], "types", 4)?.value)?.join(",") !==
    "completed"
  ) {
    p.push("workflow_run types must be [completed]");
  }
  return p;
}

/** 2. The build job deploys a workflow_run only after a successful Release. */
function checkSuccessGuard(yaml: string): string[] {
  const build = jobs(yaml).get("build");
  const cond = (build ? jobKey(build, "if")?.value : undefined) ?? "";
  const ok =
    /github\.event_name != 'workflow_run'/.test(cond) &&
    /\|\|\s*github\.event\.workflow_run\.conclusion == 'success'$/.test(cond);
  return ok
    ? []
    : [`build \`if:\` must guard workflow_run on success, got '${cond}'`];
}

/** 3. Top-level permissions are exactly contents: read. */
function checkTopPermissions(yaml: string): string[] {
  const perms = mapOf(topKey(yaml, "permissions"));
  return perms &&
    Object.keys(perms).join(",") === "contents" &&
    perms.contents === "read"
    ? []
    : ["top-level permissions must be exactly `contents: read`"];
}

/** 4. Only `deploy` holds pages: write and id-token: write (exactly); build holds exactly contents: read and pages: read. */
function checkJobPermissions(yaml: string): string[] {
  const p: string[] = [];
  const all = jobs(yaml);
  const build = all.get("build");
  const deploy = all.get("deploy");
  if (!build || !deploy) return ["jobs build and deploy are required"];
  const b = mapOf(jobKey(build, "permissions"));
  const buildPerms = jobKey(build, "permissions");
  if (
    buildPerms &&
    /:\s*write\b/.test(buildPerms.body.join("\n") + buildPerms.value)
  ) {
    p.push("build must not grant any write permission");
  }
  if (
    !b ||
    Object.keys(b).sort().join(",") !== "contents,pages" ||
    b["contents"] !== "read" ||
    b["pages"] !== "read"
  ) {
    p.push("build permissions must be exactly contents: read and pages: read");
  }
  const d = mapOf(jobKey(deploy, "permissions"));
  if (
    !d ||
    Object.keys(d).sort().join(",") !== "id-token,pages" ||
    d["pages"] !== "write" ||
    d["id-token"] !== "write"
  ) {
    p.push(
      "deploy permissions must be exactly pages: write and id-token: write",
    );
  }
  if (jobKey(deploy, "needs")?.value !== "build")
    p.push("deploy must need build");
  return p;
}

/** 5. deploy uses the github-pages environment with the deployment URL. */
function checkEnvironment(yaml: string): string[] {
  const deploy = jobs(yaml).get("deploy");
  const env = mapOf(deploy ? jobKey(deploy, "environment") : undefined);
  const p: string[] = [];
  if (env?.name !== "github-pages")
    p.push("environment name must be github-pages");
  if (env?.url !== "${{ steps.deployment.outputs.page_url }}") {
    p.push("environment url must be the deployment page_url");
  }
  const step = allSteps(yaml).find((s) =>
    /actions\/deploy-pages@/.test(s.text),
  );
  if (!step || !/^\s*(- )?id:\s*deployment\s*$/m.test(step.text)) {
    p.push("deploy-pages step must have id: deployment");
  }
  return p;
}

/** 6. Pinned action majors. */
const MAJORS: Record<string, string> = {
  "actions/checkout": "v7",
  "pnpm/action-setup": "v6",
  "actions/setup-node": "v7",
  "actions/configure-pages": "v6",
  "actions/upload-pages-artifact": "v5",
  "actions/deploy-pages": "v5",
};
function checkActionMajors(yaml: string): string[] {
  const p: string[] = [];
  const used = new Map<string, string>();
  for (const m of yaml.matchAll(/uses:\s*([\w./-]+)@(\S+)/g)) {
    used.set(m[1] ?? "", m[2] ?? "");
  }
  for (const [action, major] of Object.entries(MAJORS)) {
    if (used.get(action) !== major) {
      p.push(
        `${action} must be @${major}, got @${used.get(action) ?? "(missing)"}`,
      );
    }
  }
  for (const action of used.keys()) {
    if (!(action in MAJORS)) p.push(`unexpected action ${action}`);
  }
  return p;
}

/** 7. Every checkout sets persist-credentials: false. */
function checkPersistCredentials(yaml: string): string[] {
  const steps = allSteps(yaml).filter((s) => /actions\/checkout@/.test(s.text));
  const p = steps
    .filter((s) => !/persist-credentials:\s*false\b/.test(s.text))
    .map((s) => `${s.job}: checkout without persist-credentials: false`);
  if (steps.length === 0) p.push("no actions/checkout step found");
  return p;
}

/** 8. The site build command exists and resolves to the `site` workspace's build script. */
function checkSiteBuild(yaml: string): string[] {
  const cmds = runTexts(yaml).map((t) => t.trim());
  const p: string[] = [];
  if (!cmds.includes("pnpm install --frozen-lockfile")) {
    p.push("missing `pnpm install --frozen-lockfile`");
  }
  if (!cmds.includes("pnpm --filter site build")) {
    p.push("missing `pnpm --filter site build`");
  }
  const manifest = JSON.parse(read("apps/site/package.json")) as {
    name?: string;
    scripts?: Record<string, string>;
  };
  if (manifest.name !== "site")
    p.push("apps/site must be the `site` workspace");
  if (!("build" in (manifest.scripts ?? {})))
    p.push("site has no build script");
  return p;
}

/** 9. The Pages artifact is apps/site/dist. */
function checkUploadPath(yaml: string): string[] {
  const step = allSteps(yaml).find((s) =>
    /actions\/upload-pages-artifact@/.test(s.text),
  );
  return step && /^\s*path:\s*apps\/site\/dist\s*$/m.test(step.text)
    ? []
    : ["upload-pages-artifact must have `path: apps/site/dist`"];
}

/** 10. concurrency: group pages, never cancel a running deploy. */
function checkConcurrency(yaml: string): string[] {
  const c = mapOf(topKey(yaml, "concurrency"));
  return c?.group === "pages" && c["cancel-in-progress"] === "false"
    ? []
    : ["concurrency must be group: pages with cancel-in-progress: false"];
}

/** 11. No `${{` inside any `run:` value. */
function checkRunInterpolation(yaml: string): string[] {
  return runTexts(yaml)
    .filter((t) => t.includes("${{"))
    .map((t) => `run value interpolates an expression: ${t.split("\n")[0]}`);
}

const CHECKS: [string, (y: string) => string[]][] = [
  ["triggers", checkTriggers],
  ["success guard", checkSuccessGuard],
  ["top-level permissions", checkTopPermissions],
  ["job permissions", checkJobPermissions],
  ["environment", checkEnvironment],
  ["action majors", checkActionMajors],
  ["persist-credentials", checkPersistCredentials],
  ["site build", checkSiteBuild],
  ["upload path", checkUploadPath],
  ["concurrency", checkConcurrency],
  ["run interpolation", checkRunInterpolation],
];

// ---------------------------------------------------------------------------
// samples
// ---------------------------------------------------------------------------

const GOOD = `name: Pages

on:
  push:
    branches: [main]
    paths: [apps/site/**, packages/**, pnpm-lock.yaml, .github/workflows/pages.yml]
  workflow_run:
    workflows: [Release]
    types: [completed]
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  build:
    if: github.event_name != 'workflow_run' || github.event.workflow_run.conclusion == 'success'
    runs-on: ubuntu-22.04
    permissions:
      contents: read
      pages: read
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false
      - uses: pnpm/action-setup@v6
      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
      - run: pnpm install --frozen-lockfile
      - run: pnpm --filter site build
      - uses: actions/configure-pages@v6
      - uses: actions/upload-pages-artifact@v5
        with:
          path: apps/site/dist

  deploy:
    needs: build
    runs-on: ubuntu-22.04
    permissions:
      pages: write
      id-token: write
    environment:
      name: github-pages
      url: \${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v5
`;

function mutate(text: string, from: string, to: string): string {
  if (!text.includes(from)) throw new Error(`sample lacks '${from}'`);
  return text.replace(from, to);
}

type Mutation = [name: string, from: string, to: string];

const MUTATIONS: Record<string, Mutation[]> = {
  triggers: [
    [
      "an added pull_request trigger",
      "  workflow_dispatch:",
      "  pull_request:\n  workflow_dispatch:",
    ],
    ["a narrower path filter", "packages/**, ", ""],
    ["another branch", "branches: [main]", "branches: [main, dev]"],
    ["another upstream workflow", "workflows: [Release]", "workflows: [CI]"],
    ["other workflow_run types", "types: [completed]", "types: [requested]"],
  ],
  "success guard": [
    [
      "a missing success check",
      " || github.event.workflow_run.conclusion == 'success'",
      "",
    ],
    ["a failure check", "conclusion == 'success'", "conclusion == 'failure'"],
    [
      "no guard at all",
      "    if: github.event_name != 'workflow_run' || github.event.workflow_run.conclusion == 'success'\n",
      "",
    ],
  ],
  "top-level permissions": [
    [
      "write-all contents",
      "permissions:\n  contents: read",
      "permissions:\n  contents: write",
    ],
    [
      "an extra top-level scope",
      "permissions:\n  contents: read",
      "permissions:\n  contents: read\n  pages: write",
    ],
  ],
  "job permissions": [
    ["pages: write on build", "      pages: read\n", "      pages: write\n"],
    ["a build without pages: read", "      pages: read\n", ""],
    [
      "id-token: write on build",
      "      pages: read\n",
      "      pages: read\n      id-token: write\n",
    ],
    ["a missing id-token", "      id-token: write\n", ""],
    [
      "an extra deploy scope",
      "      id-token: write\n",
      "      id-token: write\n      contents: write\n",
    ],
    ["a deploy that does not need build", "    needs: build\n", ""],
  ],
  environment: [
    ["another environment", "name: github-pages", "name: production"],
    [
      "a missing url",
      "      url: ${{ steps.deployment.outputs.page_url }}\n",
      "",
    ],
    [
      "a missing deployment id",
      "      - id: deployment\n        uses:",
      "      - uses:",
    ],
  ],
  "action majors": [
    ["checkout v6", "actions/checkout@v7", "actions/checkout@v6"],
    ["deploy-pages v4", "actions/deploy-pages@v5", "actions/deploy-pages@v4"],
    [
      "a branch ref",
      "actions/configure-pages@v6",
      "actions/configure-pages@main",
    ],
    [
      "an extra action",
      "      - uses: pnpm/action-setup@v6",
      "      - uses: evil/action@v1\n      - uses: pnpm/action-setup@v6",
    ],
  ],
  "persist-credentials": [
    [
      "persist-credentials true",
      "persist-credentials: false",
      "persist-credentials: true",
    ],
    [
      "no persist-credentials",
      "        with:\n          persist-credentials: false\n",
      "",
    ],
  ],
  "site build": [
    [
      "another filter",
      "pnpm --filter site build",
      "pnpm --filter desktop build",
    ],
    [
      "a missing frozen lockfile",
      "pnpm install --frozen-lockfile",
      "pnpm install",
    ],
  ],
  "upload path": [
    ["another path", "path: apps/site/dist", "path: apps/desktop/dist"],
  ],
  concurrency: [
    [
      "cancel-in-progress true",
      "cancel-in-progress: false",
      "cancel-in-progress: true",
    ],
    ["another group", "group: pages", "group: other"],
  ],
  "run interpolation": [
    [
      "an inline expression",
      "run: pnpm --filter site build",
      "run: echo ${{ github.event.workflow_run.head_branch }}",
    ],
    [
      "a block expression",
      "      - run: pnpm install --frozen-lockfile",
      "      - run: |\n          echo hi\n          echo ${{ github.sha }}\n      - run: pnpm install --frozen-lockfile",
    ],
  ],
};

describe("pages.yml contract", () => {
  const real = read(PAGES);
  for (const [name, check] of CHECKS) {
    describe(name, () => {
      it("passes on the real workflow", () => {
        expect(check(real)).toEqual([]);
      });
      it("passes on the good sample (true negative)", () => {
        expect(check(GOOD)).toEqual([]);
      });
      it.each(MUTATIONS[name] ?? [])(
        "flags %s (true positive)",
        (_n, from, to) => {
          expect(check(mutate(GOOD, from, to)).length).toBeGreaterThan(0);
        },
      );
    });
  }
  it("has a true-positive mutation set for every check", () => {
    for (const [name] of CHECKS) {
      expect((MUTATIONS[name] ?? []).length).toBeGreaterThan(0);
    }
  });
  it("names the workflow Pages", () => {
    expect(real).toMatch(/^name: Pages$/m);
  });
});
