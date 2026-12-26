import { describe, expect, it } from "vitest";
import { AI_PREFS_KEY, readAiPrefs, storeAiPrefs } from "./aiPrefs";

const store = (raw: string | null) => ({ getItem: () => raw });
const throwing = () => {
  throw new Error("denied");
};
const DEFAULTS = {
  baseUrl: "http://localhost:11434",
  model: null,
  timeoutSecs: 120,
};

describe("aiPrefs", () => {
  it("uses the shir.ai key", () => {
    expect(AI_PREFS_KEY).toBe("shir.ai");
  });

  it.each([
    null,
    "{nope",
    "null",
    '{"baseUrl":5,"model":7,"timeoutSecs":"30"}',
    '{"baseUrl":"  ","model":""}',
  ])("defaults for %s", (raw) => {
    expect(readAiPrefs(store(raw))).toEqual(DEFAULTS);
  });

  it("defaults for absent or throwing storage", () => {
    expect(readAiPrefs(undefined)).toEqual(DEFAULTS);
    expect(readAiPrefs({ getItem: throwing })).toEqual(DEFAULTS);
  });

  it.each([
    [1, 10],
    [10, 10],
    [600, 600],
    [9999, 600],
  ])("clamps timeout %i to %i", (stored, read) => {
    const raw = JSON.stringify({ timeoutSecs: stored });
    expect(readAiPrefs(store(raw)).timeoutSecs).toBe(read);
  });

  it("round-trips and swallows storage errors", () => {
    let saved = "";
    const prefs = {
      baseUrl: "http://192.168.1.4:11434",
      model: "llama3.2",
      timeoutSecs: 45,
    };
    storeAiPrefs({ setItem: (_k, v) => (saved = v) }, prefs);
    expect(readAiPrefs(store(saved))).toEqual(prefs);
    expect(() => storeAiPrefs({ setItem: throwing }, prefs)).not.toThrow();
  });
});
