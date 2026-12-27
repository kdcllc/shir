// G17 contract: the design gates stay wired (dependency-cruiser package rules,
// Stop and pre-push hooks, CI workflow, root scripts) and the excluded install
// files stay absent. Each check is a pure helper returning problems; it is
// asserted empty on the real input and non-empty on a mutated copy.
import { cruise } from "dependency-cruiser";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string): string =>
  readFileSync(path.join(root, rel), "utf8").replaceAll("\r\n", "\n");

/** Replaces `find`, failing loudly if the mutation would be a no-op. */
const mutate = (text: string, find: string, replacement: string): string => {
  expect(text).toContain(find);
  return text.replace(find, () => replacement);
};

type Rules = { forbidden: { name: string }[] };
const rules = createRequire(import.meta.url)(
  path.join(root, ".dependency-cruiser.cjs"),
) as Rules;

const CORE = "packages/chord-core/src";
const RENDER = "packages/chord-render/src";
const APP = "apps/desktop/src";

/** Writes `files` to a temp tree and returns the sorted violated rule names. */
async function violations(
  dirs: string[],
  files: Record<string, string>,
  ruleSet: Rules,
): Promise<string[]> {
  const base = mkdtempSync(path.join(dirs[0]!, "case-"));
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(base, rel)), { recursive: true });
    writeFileSync(path.join(base, rel), text);
  }
  const result = await cruise(Object.keys(files), {
    baseDir: base,
    ruleSet: ruleSet as never,
    validate: true,
    tsPreCompilationDeps: true,
  });
  if (typeof result.output === "string") throw new Error("unexpected output");
  return result.output.summary.violations.map((v) => v.rule.name).sort();
}

const imports = (spec: string): string =>
  `import { x } from "${spec}";\nexport const y = x;\n`;
const LEAF = "export const x = 1;\n";

const CORE_TO_RENDER = {
  [`${CORE}/a.ts`]: imports("../../chord-render/src/b"),
  [`${RENDER}/b.ts`]: LEAF,
};

describe("(a) dependency-cruiser package rules", () => {
  const dirs: string[] = [];
  beforeAll(() => {
    // macOS tmpdir() is a symlink; depcruise rule paths need the real one.
    dirs.push(realpathSync(mkdtempSync(path.join(tmpdir(), "g17-depcruise-"))));
  });
  afterAll(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  });

  it("flags chord-core importing chord-render", async () => {
    expect(await violations(dirs, CORE_TO_RENDER, rules)).toEqual([
      "core-not-to-render-or-apps",
    ]);
  });

  it("flags chord-render importing apps", async () => {
    const files = {
      [`${RENDER}/a.ts`]: imports("../../../apps/desktop/src/b"),
      [`${APP}/b.ts`]: LEAF,
    };
    expect(await violations(dirs, files, rules)).toEqual([
      "render-not-to-apps",
    ]);
  });

  it("flags a two-file cycle", async () => {
    const files = {
      [`${APP}/a.ts`]: 'import { b } from "./b";\nexport const a = () => b;\n',
      [`${APP}/b.ts`]: 'import { a } from "./a";\nexport const b = () => a;\n',
    };
    const found = await violations(dirs, files, rules);
    expect(found.length).toBeGreaterThan(0);
    expect(new Set(found)).toEqual(new Set(["no-circular"]));
  });

  it("allows apps importing packages (true negative)", async () => {
    const files = {
      [`${APP}/a.ts`]:
        imports("../../../../packages/chord-core/src/c") +
        'export * from "../../../../packages/chord-render/src/r";\n',
      [`${CORE}/c.ts`]: LEAF,
      [`${RENDER}/r.ts`]: LEAF,
    };
    expect(await violations(dirs, files, rules)).toEqual([]);
  });

  it("stops flagging the bad import once the rule is removed", async () => {
    const without = {
      ...rules,
      forbidden: rules.forbidden.filter(
        (r) => r.name !== "core-not-to-render-or-apps",
      ),
    };
    expect(without.forbidden.length).toBe(rules.forbidden.length - 1);
    expect(await violations(dirs, CORE_TO_RENDER, without)).toEqual([]);
  });
});

interface Hook {
  matcher?: string;
  hooks?: { command?: string }[];
}

function settingsProblems(source: string): string[] {
  const { hooks = {} } = JSON.parse(source) as {
    hooks?: { PreToolUse?: Hook[]; Stop?: Hook[] };
  };
  const out: string[] = [];
  const guard = (hooks.PreToolUse ?? []).some(
    (entry) =>
      entry.matcher?.includes("Edit") &&
      entry.matcher.includes("Write") &&
      entry.hooks?.some((h) => h.command?.includes("_kit/kit-guard.sh")),
  );
  if (!guard) out.push("PreToolUse kit-guard hook missing");
  const stop = (hooks.Stop ?? [])
    .flatMap((entry) => entry.hooks ?? [])
    .some(
      (h) =>
        h.command?.includes("software-design/scripts/gate") &&
        h.command.includes("--scope closure"),
    );
  if (!stop) out.push("Stop closure gate hook missing");
  return out;
}

describe("(b) .claude/settings.json hooks", () => {
  const source = read(".claude/settings.json");
  const without = (event: "PreToolUse" | "Stop"): string => {
    const json = JSON.parse(source) as { hooks: Record<string, unknown> };
    expect(json.hooks[event]).toBeDefined();
    delete json.hooks[event];
    return JSON.stringify(json);
  };

  it("keeps the kit-guard hook and runs the closure gate on Stop", () => {
    expect(settingsProblems(source)).toEqual([]);
  });
  it("flags a copy without the Stop hook", () => {
    expect(settingsProblems(without("Stop"))).toEqual([
      "Stop closure gate hook missing",
    ]);
  });
  it("flags a copy without the kit-guard hook or with another scope", () => {
    expect(settingsProblems(without("PreToolUse"))).toEqual([
      "PreToolUse kit-guard hook missing",
    ]);
    expect(
      settingsProblems(mutate(source, "--scope closure", "--scope file")),
    ).toEqual(["Stop closure gate hook missing"]);
  });
});

const uncomment = (text: string): string[] =>
  text.split("\n").filter((line) => !/^\s*(#|$)/.test(line));

const indentOf = (line: string): number =>
  line.length - line.trimStart().length;

/** Lines nested under the first line matching `head`. */
function block(lines: string[], head: RegExp): string[] {
  const start = lines.findIndex((line) => head.test(line));
  if (start < 0) return [];
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => indentOf(l) <= indentOf(lines[start]!));
  return end < 0 ? rest : rest.slice(0, end);
}

/** Every `run:` value, inline or block scalar. */
function runTexts(lines: string[]): string[] {
  return lines.flatMap((line, i) => {
    const match = /^(\s*(?:- )?)run:\s*(.*)$/.exec(line);
    if (!match) return [];
    if (!/^[|>]/.test(match[2]!)) return [match[2]!.trim()];
    const rest = lines.slice(i + 1);
    const end = rest.findIndex((l) => indentOf(l) <= match[1]!.length);
    return [
      (end < 0 ? rest : rest.slice(0, end)).map((l) => l.trim()).join("\n"),
    ];
  });
}

function lefthookProblems(yaml: string): string[] {
  const runs = runTexts(block(uncomment(yaml), /^pre-push:/));
  const out: string[] = [];
  if (
    !runs.some(
      (r) =>
        r.includes("software-design/scripts/gate") &&
        r.includes("--scope full"),
    )
  )
    out.push("pre-push does not run gate --scope full");
  if (!runs.some((r) => /(^|[\n;&] *)bash scripts\/rust-gate\.sh\b/.test(r)))
    out.push("pre-push does not run scripts/rust-gate.sh");
  return out;
}

describe("(c) lefthook.yml pre-push", () => {
  const yaml = read("lefthook.yml");

  it("runs the full design gate and the rust gate", () => {
    expect(lefthookProblems(yaml)).toEqual([]);
  });
  it("flags a weakened scope", () => {
    expect(
      lefthookProblems(mutate(yaml, "--scope full", "--scope closure")),
    ).toEqual(["pre-push does not run gate --scope full"]);
  });
  it("flags a commented-out rust gate", () => {
    expect(
      lefthookProblems(
        mutate(yaml, "run: bash scripts", "# run: bash scripts"),
      ),
    ).toEqual(["pre-push does not run scripts/rust-gate.sh"]);
  });
  it("flags commands moved off pre-push", () => {
    expect(
      lefthookProblems(mutate(yaml, "pre-push:", "pre-commit:")),
    ).toHaveLength(2);
  });
});

function workflowProblems(yaml: string): string[] {
  const lines = uncomment(yaml);
  const runs = runTexts(block(lines, /^jobs:/));
  const out: string[] = [];
  for (const cmd of ["pnpm design:gate", "bash scripts/rust-gate.sh"])
    if (!runs.includes(cmd)) out.push(`no job runs ${cmd}`);
  const perms = block(lines, /^permissions:/).map((l) => l.trim());
  if (
    perms.join() !== "contents: read" ||
    lines.filter((l) => /^\s*permissions:/.test(l)).length !== 1
  )
    out.push("permissions must be only contents: read");
  if (runTexts(lines).some((r) => r.includes("${{")))
    out.push("expression interpolated in a run: block");
  return out;
}

describe("(d) design-gates workflow", () => {
  const yaml = read(".github/workflows/design-gates.yml");

  it("runs both gates read-only with no interpolation in run:", () => {
    expect(workflowProblems(yaml)).toEqual([]);
  });
  it.each(["run: pnpm design:gate", "run: bash scripts/rust-gate.sh"])(
    "flags a job that no longer has `%s`",
    (line) => {
      expect(workflowProblems(mutate(yaml, line, "run: echo"))).toEqual([
        `no job runs ${line.slice("run: ".length)}`,
      ]);
    },
  );
  it("flags write permission and a job-level override", () => {
    const problem = ["permissions must be only contents: read"];
    expect(
      workflowProblems(mutate(yaml, "contents: read", "contents: write")),
    ).toEqual(problem);
    expect(
      workflowProblems(
        mutate(
          yaml,
          "  rust:\n",
          "  rust:\n    permissions:\n      contents: write\n",
        ),
      ),
    ).toEqual(problem);
  });
  it("flags an expression inside a block run:", () => {
    const bad = mutate(
      yaml,
      "sudo apt-get update",
      "echo ${{ github.head_ref }}",
    );
    expect(workflowProblems(bad)).toEqual([
      "expression interpolated in a run: block",
    ]);
  });
});

const EXCLUDED = [
  "biome.json",
  "tsconfig.strict.json",
  ".github/workflows/software-design-typescript.yml",
];

function installProblems(
  exists: (rel: string) => boolean,
  layout: string,
): string[] {
  const out = EXCLUDED.filter(exists).map((rel) => `${rel} must not exist`);
  if (uncomment(layout).some((l) => /^\s*naming\s+typescript\s+file\b/.test(l)))
    out.push("layout.txt declares a typescript file naming rule");
  return out;
}

describe("(e) excluded install files", () => {
  const onDisk = (rel: string): boolean => existsSync(path.join(root, rel));
  const layout = read("design/layout.txt");

  it("are absent and the layout sets no file naming", () => {
    expect(installProblems(onDisk, layout)).toEqual([]);
  });
  it.each(EXCLUDED)("flags %s when present", (file) => {
    expect(installProblems((rel) => rel === file, layout)).toEqual([
      `${file} must not exist`,
    ]);
  });
  it("flags an added naming directive", () => {
    expect(
      installProblems(onDisk, `${layout}\nnaming typescript file kebab-case\n`),
    ).toEqual(["layout.txt declares a typescript file naming rule"]);
  });
});

function scriptProblems(source: string): string[] {
  const { scripts = {} } = JSON.parse(source) as {
    scripts?: Record<string, string>;
  };
  const out: string[] = [];
  if (
    !/^bash \.claude\/skills\/software-design\/scripts\/gate .*--scope full\b/.test(
      scripts["design:gate"] ?? "",
    )
  )
    out.push("design:gate does not run the full gate");
  if (scripts["rust:gate"] !== "bash scripts/rust-gate.sh")
    out.push("rust:gate does not run scripts/rust-gate.sh");
  return out;
}

describe("(f) root package.json scripts", () => {
  const source = read("package.json");

  it("point at the design gate and rust-gate.sh", () => {
    expect(scriptProblems(source)).toEqual([]);
  });
  it("flags a repointed design:gate", () => {
    expect(
      scriptProblems(mutate(source, "software-design/scripts/gate", "x/gate")),
    ).toEqual(["design:gate does not run the full gate"]);
  });
  it("flags a repointed rust:gate", () => {
    expect(
      scriptProblems(
        mutate(source, "bash scripts/rust-gate.sh", "cargo clippy"),
      ),
    ).toEqual(["rust:gate does not run scripts/rust-gate.sh"]);
  });
});
