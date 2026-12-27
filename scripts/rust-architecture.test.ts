// Layer fitness for the Rust crate: the db layer must not import the tauri
// crate or the commands layer (commands depends on db, never the reverse).
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const RULES = [
  {
    id: "db-imports-commands",
    pattern: /\b(?:crate|super)(?:::super)*::commands\b/,
  },
  { id: "db-imports-tauri", pattern: /\buse\s+tauri\b|\btauri::/ },
];

export function findRustLayerViolations(
  files: { path: string; text: string }[],
): string[] {
  return files
    .filter((file) => /(^|\/)src\/db\//.test(file.path))
    .flatMap((file) => {
      const code = file.text
        .split("\n")
        .filter((line) => !line.trim().startsWith("//"))
        .join("\n");
      return RULES.filter((rule) => rule.pattern.test(code)).map(
        (rule) => `${file.path}: ${rule.id}`,
      );
    });
}

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const check = (file: string, text: string): string[] =>
  findRustLayerViolations([{ path: file, text }]);

describe("findRustLayerViolations", () => {
  it("flags a db file importing commands", () => {
    expect(check("src/db/repo.rs", "use crate::commands::state;\n")).toEqual([
      "src/db/repo.rs: db-imports-commands",
    ]);
    expect(
      check("src/db/repo.rs", "use super::super::commands::state;\n"),
    ).toEqual(["src/db/repo.rs: db-imports-commands"]);
  });

  it("flags a db file importing tauri", () => {
    expect(check("src/db/repo.rs", "use tauri::State;\n")).toEqual([
      "src/db/repo.rs: db-imports-tauri",
    ]);
  });

  it("accepts a db file importing only its own layer", () => {
    expect(
      check("src/db/repo.rs", "use crate::db::DbError;\nuse super::model;\n"),
    ).toEqual([]);
  });

  it("ignores files outside src/db/", () => {
    expect(
      check(
        "src/commands/state.rs",
        "use tauri::State;\nuse crate::commands::files;\n",
      ),
    ).toEqual([]);
  });

  it("ignores comment lines", () => {
    expect(
      check(
        "src/db/repo.rs",
        "// use tauri::State;\n  /// see crate::commands::state\n",
      ),
    ).toEqual([]);
  });

  it("finds no violation in the real db layer", () => {
    const dbDir = path.join(repoRoot, "apps/desktop/src-tauri/src/db");
    const files = readdirSync(dbDir, { recursive: true, encoding: "utf8" })
      .filter((name) => name.endsWith(".rs"))
      .map((name) => ({
        path: `src/db/${name.replaceAll("\\", "/")}`,
        text: readFileSync(path.join(dbDir, name), "utf8"),
      }));
    expect(files.length).toBeGreaterThan(0);
    expect(findRustLayerViolations(files)).toEqual([]);
  });
});
