import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const src = path.resolve(import.meta.dirname, "..");
const read = (rel: string): string =>
  readFileSync(path.join(src, rel), "utf8").replace(/\/\*[\s\S]*?\*\//gu, "");
const tokens = read("styles/tokens.css");

/** Custom properties of the block that starts with `head` (a whole selector line). */
function palette(head: RegExp): Record<string, string> {
  const match = head.exec(tokens);
  if (!match) throw new Error(`block ${head.source} not found`);
  const body = tokens.slice(match.index + match[0].length).split("}")[0]!;
  return Object.fromEntries(
    [...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/gu)].map((m) => [
      m[1]!,
      m[2]!.trim(),
    ]),
  );
}

const light = palette(/^:root \{/mu);
const dark = palette(/^:root\[data-theme="dark"\] \{/mu);
const systemDark = palette(
  /@media \(prefers-color-scheme: dark\) \{\s*:root\[data-theme="system"\] \{/u,
);

function luminance(hex: string): number {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/iu.exec(hex);
  if (!m) throw new Error(`not a hex colour: ${hex}`);
  const full = m[1]!.length === 3 ? m[1]!.replace(/./gu, "$&$&") : m[1]!;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const moduleCss = readdirSync(src, {
  recursive: true,
  encoding: "utf8",
}).filter((f) => f.endsWith(".module.css"));

const TASK_MODULES = [
  "App.module.css",
  "export/PrintDocument.module.css",
  ...[
    "AboutDialog",
    "AiImportDialog",
    "ChordPicker",
    "ConfirmDiscard",
    "DiagnosticsPanel",
    "Editor",
    "LocaleToggle",
    "MetaForm",
    "NavRail",
    "SearchBox",
    "SectionControls",
    "SetlistEditor",
    "SetlistsPanel",
    "SongHeader",
    "SongList",
    "ViewControls",
    "VisualEditor",
  ].map((n) => `components/${n}.module.css`),
];

describe("theme tokens", () => {
  it.each([
    ["light", light],
    ["dark", dark],
    ["system", systemDark],
  ])("%s text pairs meet WCAG AA 4.5:1", (_name, p) => {
    for (const [fg, bg] of [
      ["--text", "--surface"],
      ["--text-muted", "--surface"],
      ["--accent-text", "--accent"],
      ["--danger", "--surface"],
      ["--success", "--surface"],
    ] as const) {
      expect(contrast(p[fg]!, p[bg]!), `${fg} on ${bg}`).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });

  it("system with a dark OS uses exactly the dark palette", () => {
    expect(systemDark).toEqual(dark);
  });

  it("defines every token in light and overrides the colours in dark", () => {
    const colours = Object.keys(dark);
    for (const name of [
      "--surface",
      "--surface-raised",
      "--surface-sunken",
      "--text",
      "--text-muted",
      "--border",
      "--accent",
      "--accent-text",
      "--focus-ring",
      "--danger",
      "--success",
      "--backdrop",
      "--shadow",
    ]) {
      expect(colours).toContain(name);
    }
    for (const name of [...colours, "--radius-md", "--space-4"]) {
      expect(Object.keys(light)).toContain(name);
    }
  });

  it("forces black on white in print, after the dark blocks", () => {
    const print = tokens.slice(tokens.indexOf("@media print"));
    expect(print).toMatch(/:root\[data-theme\]\s*\{/u);
    expect(print).toMatch(/--surface:\s*#fff;/u);
    expect(print).toMatch(/--text:\s*#000;/u);
    expect(tokens.indexOf("@media print")).toBeGreaterThan(
      tokens.indexOf("prefers-color-scheme: dark"),
    );
    const global = read("styles/global.css");
    const globalPrint = global.slice(global.indexOf("@media print"));
    expect(globalPrint).toMatch(/color-scheme:\s*light;/u);
    expect(globalPrint).toMatch(
      /body\s*\{\s*background:\s*#fff;\s*color:\s*#000;/u,
    );
  });
});

describe("stylesheets follow the forced theme", () => {
  it("no component module declares color-scheme", () => {
    expect(moduleCss.length).toBeGreaterThan(15);
    expect(moduleCss.filter((f) => /color-scheme\s*:/u.test(read(f)))).toEqual(
      [],
    );
  });

  it("the task's modules hold no rgb(0 0 0 literal", () => {
    expect(TASK_MODULES.filter((f) => read(f).includes("rgb(0 0 0"))).toEqual(
      [],
    );
  });

  it("backdrops and the picker shadow use tokens", () => {
    for (const n of ["AboutDialog", "AiImportDialog", "ConfirmDiscard"]) {
      expect(read(`components/${n}.module.css`)).toContain("var(--backdrop)");
    }
    expect(read("components/ChordPicker.module.css")).toContain(
      "box-shadow: var(--shadow)",
    );
  });
});

/** Selectors that lower opacity without applying only to a disabled control. */
function dimmedSelectors(css: string): string[] {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/gu)]
    .filter(([, selector, body]) =>
      [...body!.matchAll(/(?<![\w-])opacity\s*:\s*([\d.]+%?)/gu)].some(
        (m) =>
          parseFloat(m[1]!) < (m[1]!.endsWith("%") ? 100 : 1) &&
          // `:not(:disabled)` names the enabled state, so it earns no exemption.
          !selector!.replace(/:not\([^)]*\)/gu, "").includes(":disabled"),
      ),
    )
    .map(([, selector]) => selector!.trim());
}

describe("locale toggle, list, header and control colours", () => {
  const modules = [
    "LocaleToggle",
    "SongIndex",
    "SongHeader",
    "ViewControls",
    "LibraryControls",
  ].map((n) => `components/${n}.module.css`);

  it("exempts :disabled but not :not(:disabled) from the opacity ban", () => {
    expect(dimmedSelectors(".x:hover:not(:disabled){opacity:.5}")).toEqual([
      ".x:hover:not(:disabled)",
    ]);
    expect(dimmedSelectors(".x:disabled{opacity:.5}")).toEqual([]);
  });

  it.each(modules)("%s dims nothing but disabled controls", (file) => {
    expect(dimmedSelectors(read(file))).toEqual([]);
  });

  /** Alpha colour syntax, and opacity on anything but a disabled control. */
  const alphaUses = (css: string): string[] => [
    ...(css.match(
      /(?:rgba|hsla)\(|\/\s*[\d.]+%?\s*\)|#[0-9a-f]{8}(?![0-9a-f])/giu,
    ) ?? []),
    ...dimmedSelectors(css),
  ];

  it("recognises each kind of alpha colour", () => {
    for (const css of [
      ".a{color:rgba(0,0,0,.5)}",
      ".a{color:hsla(0,0%,0%,.5)}",
      ".a{color:rgb(0 0 0 / 50%)}",
      ".a{color:hsl(0 0% 0% / 0.5)}",
      ".a{color:#00000080}",
      ".a{opacity:.5}",
    ]) {
      expect(alphaUses(css), css).toHaveLength(1);
    }
    expect(alphaUses(".a{color:#000000;grid-column:2 / -1}")).toEqual([]);
  });

  it.each(["SongHeader", "SongIndex", "SongList"])(
    "%s uses no alpha colours",
    (name) => {
      expect(alphaUses(read(`components/${name}.module.css`))).toEqual([]);
    },
  );
});

describe("no system colours", () => {
  const styles = readdirSync(path.join(src, "styles"))
    .filter((f) => f.endsWith(".css"))
    .map((f) => `styles/${f}`);

  // Every CSS system colour but Canvas/CanvasText, which follow `color-scheme`.
  const keyword = new RegExp(
    `(?<![\\w-])(?:${[
      "AccentColor",
      "AccentColorText",
      "ActiveText",
      "ButtonBorder",
      "ButtonFace",
      "ButtonText",
      "Field",
      "FieldText",
      "GrayText",
      "Highlight",
      "HighlightText",
      "LinkText",
      "Mark",
      "MarkText",
      "SelectedItem",
      "SelectedItemText",
      "VisitedText",
    ].join("|")})(?![\\w-])`,
    "giu",
  );

  /*
   * System colours named in declaration values; selectors are not looked at.
   * The `}` in the lookbehind catches a declaration that follows a nested rule.
   * LinkText is only detectable statically: the browser sweep cannot see it.
   */
  const systemColours = (css: string): string[] =>
    [...css.matchAll(/(?<=[{;}]\s*)[\w-]+\s*:([^;{}]*)(?=[;}])/gu)].flatMap(
      (declaration) => declaration[1]!.match(keyword) ?? [],
    );

  it("catches a keyword in a value in any letter case", () => {
    expect(systemColours(".open { color: LinkText; }")).toEqual(["LinkText"]);
    expect(
      systemColours("@media print { a:hover { color: graytext } }"),
    ).toEqual(["graytext"]);
    expect(systemColours(".a { border: 1px solid Mark; }")).toEqual(["Mark"]);
  });

  it("catches a declaration that follows a nested rule", () => {
    expect(systemColours(".a{ .b{color:red} color: LinkText; }")).toEqual([
      "LinkText",
    ]);
  });

  it("ignores class names and token names that spell a keyword", () => {
    expect(
      systemColours(
        ".highlight:hover { color: var(--field); } .field { margin: 0 }",
      ),
    ).toEqual([]);
  });

  it("no desktop stylesheet uses a system colour", () => {
    expect(styles.length).toBeGreaterThan(1);
    const hits = [...moduleCss, ...styles].flatMap((f) =>
      systemColours(read(f)).map((name) => `${f}: ${name}`),
    );
    expect(hits).toEqual([]);
  });
});
