import { describe, expect, it } from "vitest";
import {
  readSettingsPrefs,
  SETTINGS_PREFS_KEY,
  storeSettingsPrefs,
} from "./settingsPrefs";

const store = (raw: string | null) => ({ getItem: () => raw });
const throwing = () => {
  throw new Error("denied");
};
const DEFAULTS = { theme: "system", fontScale: 100 };

describe("settingsPrefs", () => {
  it("uses the shir.settings key", () => {
    expect(SETTINGS_PREFS_KEY).toBe("shir.settings");
  });

  it.each([null, "{nope", "null", "7", '{"theme":"neon","fontScale":"115"}'])(
    "defaults for %s",
    (raw) => {
      expect(readSettingsPrefs(store(raw))).toEqual(DEFAULTS);
    },
  );

  it("defaults for absent or throwing storage", () => {
    expect(readSettingsPrefs(undefined)).toEqual(DEFAULTS);
    expect(readSettingsPrefs({ getItem: throwing })).toEqual(DEFAULTS);
  });

  it("falls back per field", () => {
    expect(
      readSettingsPrefs(store('{"theme":"dark","fontScale":101}')),
    ).toEqual({ theme: "dark", fontScale: 100 });
    expect(readSettingsPrefs(store('{"fontScale":130}'))).toEqual({
      theme: "system",
      fontScale: 130,
    });
  });

  it("round-trips and swallows storage errors", () => {
    let saved = "";
    const prefs = { theme: "light", fontScale: 90 } as const;
    storeSettingsPrefs({ setItem: (_k, v) => (saved = v) }, prefs);
    expect(readSettingsPrefs(store(saved))).toEqual(prefs);
    expect(() =>
      storeSettingsPrefs({ setItem: throwing }, prefs),
    ).not.toThrow();
  });
});
