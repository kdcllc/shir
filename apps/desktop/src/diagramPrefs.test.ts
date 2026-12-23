import { describe, expect, it } from "vitest";
import {
  DIAGRAM_PREFS_KEY,
  readDiagramPrefs,
  storeDiagramPrefs,
} from "./diagramPrefs";

const fake = (value: string | null) => ({ getItem: () => value });

describe("diagramPrefs", () => {
  it("uses the key shir.diagrams", () => {
    expect(DIAGRAM_PREFS_KEY).toBe("shir.diagrams");
  });

  it("defaults to shown when missing", () => {
    expect(readDiagramPrefs(fake(null))).toEqual({ strip: "shown" });
  });

  it("defaults to shown when malformed", () => {
    for (const raw of ["", "{", "[]", "null", '{"strip":"x"}', "7"]) {
      expect(readDiagramPrefs(fake(raw))).toEqual({ strip: "shown" });
    }
  });

  it("defaults to shown when storage throws", () => {
    const throwing = {
      getItem: () => {
        throw new Error("denied");
      },
    };
    expect(readDiagramPrefs(throwing)).toEqual({ strip: "shown" });
  });

  it("stores and reads back hidden", () => {
    storeDiagramPrefs(window.localStorage, { strip: "hidden" });
    expect(window.localStorage.getItem(DIAGRAM_PREFS_KEY)).toBe(
      '{"strip":"hidden"}',
    );
    expect(readDiagramPrefs(window.localStorage)).toEqual({ strip: "hidden" });
  });

  it("swallows a throwing setItem", () => {
    const throwing = {
      setItem: () => {
        throw new Error("full");
      },
    };
    expect(() =>
      storeDiagramPrefs(throwing, { strip: "hidden" }),
    ).not.toThrow();
  });
});
