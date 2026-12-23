import { describe, expect, it } from "vitest";
import {
  readUpdatePrefs,
  storeUpdatePrefs,
  UPDATE_PREFS_KEY,
} from "./updatePrefs";

const store = (raw: string | null) => ({ getItem: () => raw });

describe("updatePrefs", () => {
  it("uses the shir.updates key", () => {
    expect(UPDATE_PREFS_KEY).toBe("shir.updates");
  });

  it("defaults to on when missing, malformed or unreadable", () => {
    expect(readUpdatePrefs(store(null))).toEqual({ autoCheck: true });
    expect(readUpdatePrefs(store("{nope"))).toEqual({ autoCheck: true });
    expect(readUpdatePrefs(store('{"autoCheck":"no"}'))).toEqual({
      autoCheck: true,
    });
    expect(
      readUpdatePrefs({
        getItem: () => {
          throw new Error("denied");
        },
      }),
    ).toEqual({ autoCheck: true });
    expect(readUpdatePrefs(undefined)).toEqual({ autoCheck: true });
  });

  it("round-trips a stored value and swallows storage errors", () => {
    let saved = "";
    storeUpdatePrefs({ setItem: (_k, v) => (saved = v) }, { autoCheck: false });
    expect(readUpdatePrefs(store(saved))).toEqual({ autoCheck: false });
    expect(() =>
      storeUpdatePrefs(
        {
          setItem: () => {
            throw new Error("full");
          },
        },
        { autoCheck: true },
      ),
    ).not.toThrow();
  });
});
