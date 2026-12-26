// G14 cross-task contract: thumb fingers, vendor script, strip print rule, bidi
// harness config, lazy site demo, site types, desktop imports, cookie bump,
// desktop-only updater gate and the e2e diagrams spec.
// Each check is a pure helper returning problems; it is asserted empty on the
// real files and non-empty on a mutated in-memory copy (negative self-test).
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string): string =>
  readFileSync(path.join(root, rel), "utf8");

const code = (src: string): string =>
  src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const problems = (rules: [boolean, string][]): string[] =>
  rules.filter(([ok]) => !ok).map(([, message]) => message);

const thumbTypeProblems = (src: string): string[] =>
  problems([
    [
      /export type ChordFinger\s*=[^;]*"T"/.test(code(src)),
      'ChordFinger lacks "T"',
    ],
  ]);

const thumbAdapterProblems = (src: string): string[] =>
  problems([
    [
      /finger === "T"[^;]*\?\s*\[string, fret, \{ text: String\(finger\) \}\]/.test(
        code(src),
      ),
      'adapter does not label the "T" finger',
    ],
  ]);

const vendorProblems = (src: string): string[] =>
  problems([
    [!/\.(sort|toSorted)\(/.test(src), "vendor script sorts"],
    [!/\bany\b/.test(src), "vendor script uses any"],
  ]);

/** Bodies of every `@media print` block, matched by brace depth. */
function printBlocks(css: string): string {
  const src = code(css);
  let out = "";
  for (const m of src.matchAll(/@media print\s*\{/g)) {
    const start = m.index + m[0].length;
    let depth = 1;
    let end = start;
    for (; end < src.length && depth > 0; end++) {
      if (src[end] === "{") depth++;
      else if (src[end] === "}") depth--;
    }
    out += src.slice(start, end - 1);
  }
  return out;
}

const stripPrintProblems = (css: string): string[] =>
  problems([
    [
      /\[data-diagram-strip="screen"\]\s*\{[^}]*display:\s*none\s*!important/.test(
        printBlocks(css),
      ),
      "print does not hide the screen strip",
    ],
  ]);

const bidiConfigProblems = (src: string): string[] =>
  problems([
    [
      /reuseExistingServer:\s*false\b/.test(code(src)),
      "bidi harness may reuse a running server",
    ],
    [
      /process\.env\.SHIR_BIDI_PORT\b/.test(code(src)),
      "bidi port is not read from SHIR_BIDI_PORT",
    ],
  ]);

const lazyDemoProblems = (src: string): string[] =>
  problems([
    [
      !/^\s*import\s+(?!type\b)[^;]*?from\s+"\.\/Demo[^"]*"/m.test(code(src)) &&
        !/^\s*import\s+"\.\/Demo[^"]*"/m.test(code(src)),
      "Demo is imported statically",
    ],
    [
      /lazy\(\s*\(\)\s*=>\s*import\("\.\/Demo[^"]*"\)/.test(code(src)),
      "Demo is not loaded with lazy()",
    ],
  ]);

const nodeTypesProblems = (src: string): string[] => {
  const pkg = JSON.parse(src) as {
    devDependencies?: Record<string, string>;
  };
  return problems([
    [
      pkg.devDependencies?.["@types/node"] === "catalog:",
      "site does not declare @types/node",
    ],
  ]);
};

/** Value (non `import type`) import statements from the chord-core package. */
const coreImportProblems = (src: string): string[] => {
  const n = [
    ...code(src).matchAll(/^import\s+(?!type\b)[^;]*?from\s+"chord-core";/gm),
  ].length;
  return problems([[n === 1, `${n} value imports from chord-core`]]);
};

const cookieProblems = (lock: string): string[] => {
  const versions = [
    ...lock.matchAll(/name = "cookie"\nversion = "(\d+)\.(\d+)\.(\d+)/g),
  ].map((m) => [Number(m[1]), Number(m[2]), Number(m[3])] as const);
  const patched = ([major, minor, patch]: readonly [
    number,
    number,
    number,
  ]): boolean => major > 0 || minor > 18 || (minor === 18 && patch >= 4);
  return problems([
    [versions.length > 0, "cookie is not in Cargo.lock"],
    [versions.every(patched), "cookie is older than 0.18.4"],
  ]);
};

const updaterGateProblems = (src: string): string[] => {
  const lines = src.split("\n");
  const at = lines.findIndex((l) => /^\s*fn updater_enabled\(/.test(l));
  let i = at - 1;
  const attrs: string[] = [];
  while (i >= 0 && /^\s*(#\[|\/\/)/.test(lines[i] as string)) {
    attrs.push((lines[i] as string).trim());
    i--;
  }
  return problems([
    [at >= 0, "updater_enabled is missing"],
    [attrs.includes("#[cfg(desktop)]"), "updater_enabled is not desktop-only"],
  ]);
};

const e2eSpecProblems = (src: string): string[] =>
  problems([
    [
      /import\s*\{[^}]*(?<![\w$])\$(?![\w$])[^}]*\}\s*from\s*"@wdio\/globals"/.test(
        code(src),
      ),
      "spec does not import $",
    ],
    [!/\.focus\(/.test(code(src)), "spec focuses elements programmatically"],
  ]);

/** A mutation is [label, text in the real file, replacement]. */
type Mutation = [string, string | RegExp, string];
interface Contract {
  id: string;
  file: string;
  check: (src: string) => string[];
  negatives: Mutation[];
}

const CONTRACTS: Contract[] = [
  {
    id: 'a: ChordFinger includes "T"',
    file: "packages/chord-core/src/diagram/types.ts",
    check: thumbTypeProblems,
    negatives: [["T removed from the union", '| "T";', ";"]],
  },
  {
    id: 'a: the svguitar adapter handles "T"',
    file: "packages/chord-render/src/svguitarAdapter.ts",
    check: thumbAdapterProblems,
    negatives: [["thumb branch removed", 'finger === "T" || ', ""]],
  },
  {
    id: "b: vendor script keeps upstream order and is typed",
    file: "scripts/diagrams/vendor-chords-db.mjs",
    check: vendorProblems,
    negatives: [
      ["sort added", "c.voicings.map(", "c.voicings.sort().map("],
      ["any cast added", "{RawChord}", "{any}"],
    ],
  },
  {
    id: "c: print hides the screen strip",
    file: "packages/chord-render/src/DiagramStrip.module.css",
    check: stripPrintProblems,
    negatives: [
      ["rule not hiding", "display: none !important", "display: flex"],
      ["rule outside print", "@media print", "@media screen"],
    ],
  },
  {
    id: "d: bidi harness server and port",
    file: "packages/chord-render/playwright.config.ts",
    check: bidiConfigProblems,
    negatives: [
      [
        "server reused",
        "reuseExistingServer: false",
        "reuseExistingServer: !process.env.CI",
      ],
      ["port hard-coded", "process.env.SHIR_BIDI_PORT || ", ""],
    ],
  },
  {
    id: "e: site loads Demo lazily",
    file: "apps/site/src/app/components/Pages.tsx",
    check: lazyDemoProblems,
    negatives: [
      [
        "static import added",
        'from "./Layout";',
        'from "./Layout";\nimport { Demo } from "./Demo";',
      ],
      [
        "static import with extension added",
        'from "./Layout";',
        'from "./Layout";\nimport { Demo } from "./Demo.tsx";',
      ],
      ["lazy removed", 'import("./Demo")', 'import("./Other")'],
    ],
  },
  {
    id: "f: site declares @types/node",
    file: "apps/site/package.json",
    check: nodeTypesProblems,
    negatives: [["dependency removed", /\s*"@types\/node": "catalog:",/, ""]],
  },
  {
    id: "g: one value import from chord-core in App.tsx",
    file: "apps/desktop/src/App.tsx",
    check: coreImportProblems,
    negatives: [
      [
        "second import added",
        "import type {",
        'import { chordDiagram as d2 } from "chord-core";\nimport type {',
      ],
    ],
  },
  {
    id: "h: cookie is at least 0.18.4",
    file: "apps/desktop/src-tauri/Cargo.lock",
    check: cookieProblems,
    negatives: [
      [
        "one patch below the floor",
        /name = "cookie"\nversion = "[^"]+"/,
        'name = "cookie"\nversion = "0.18.3"',
      ],
      ["entry removed", 'name = "cookie"\n', 'name = "biscuit"\n'],
    ],
  },
  {
    id: "i: updater_enabled is desktop-only",
    file: "apps/desktop/src-tauri/src/lib.rs",
    check: updaterGateProblems,
    negatives: [
      [
        "gate removed",
        "#[cfg(desktop)]\nfn updater_enabled(",
        "fn updater_enabled(",
      ],
    ],
  },
  {
    id: "j: e2e diagrams spec imports $ and tabs to focus",
    file: "e2e/specs/diagrams.e2e.ts",
    check: e2eSpecProblems,
    negatives: [
      ["$ import dropped", "import { $, $$,", "import { $$,"],
      [
        "programmatic focus added",
        'await browser.keys("Tab");',
        "await $(CHORD).focus();",
      ],
    ],
  },
];

describe.each(CONTRACTS)("g14 $id", ({ file, check, negatives }) => {
  const real = read(file);

  it("holds on the real file", () => {
    expect(check(real)).toEqual([]);
  });

  it.each(negatives)("fails when %s", (_label, from, to) => {
    // Function form: a "$$" in the replacement text must stay two characters.
    const mutated = real.replace(from, () => to);
    expect(mutated).not.toBe(real);
    expect(check(mutated)).not.toEqual([]);
  });
});
