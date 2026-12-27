import { describe, expect, it } from "vitest";
import {
  HELP_PREFS_KEY,
  readHelpPrefs,
  storeHelpPrefs,
  tourSuppressed,
} from "./helpPrefs";

const store = (raw: string | null) => ({ getItem: () => raw });
const throwing = () => {
  throw new Error("denied");
};

describe("helpPrefs", () => {
  it("uses the shir.help key", () => {
    expect(HELP_PREFS_KEY).toBe("shir.help");
  });

  it.each([null, "{nope", "null", '{"tourDone":"yes"}'])(
    "defaults for %s",
    (raw) => {
      expect(readHelpPrefs(store(raw))).toEqual({ tourDone: false });
    },
  );

  it("defaults for absent or throwing storage", () => {
    expect(readHelpPrefs(undefined)).toEqual({ tourDone: false });
    expect(readHelpPrefs({ getItem: throwing })).toEqual({ tourDone: false });
  });

  it("round-trips and swallows storage errors", () => {
    let saved = "";
    storeHelpPrefs({ setItem: (_k, v) => (saved = v) }, { tourDone: true });
    expect(readHelpPrefs(store(saved))).toEqual({ tourDone: true });
    expect(() =>
      storeHelpPrefs({ setItem: throwing }, { tourDone: true }),
    ).not.toThrow();
  });

  it("suppresses the tour for the test flag or webdriver only", () => {
    expect(tourSuppressed({ __SHIR_NO_TOUR__: true })).toBe(true);
    expect(tourSuppressed({ navigator: { webdriver: true } })).toBe(true);
    expect(tourSuppressed({ navigator: { webdriver: false } })).toBe(false);
    expect(tourSuppressed({ __SHIR_NO_TOUR__: "yes" })).toBe(false);
    expect(tourSuppressed({})).toBe(false);
    expect(tourSuppressed()).toBe(true);
    delete window.__SHIR_NO_TOUR__;
    expect(tourSuppressed()).toBe(false);
  });
});
