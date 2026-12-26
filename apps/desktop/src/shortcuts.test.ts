import { describe, expect, it } from "vitest";
import { EN } from "./i18n/en";
import { matchShortcut, SHORTCUTS, type ShortcutEvent } from "./shortcuts";

const eventFor = (combo: string): ShortcutEvent => {
  const [modifier, key] = /^(Ctrl|Meta|Alt)\+/.test(combo)
    ? [combo.slice(0, combo.indexOf("+")), combo.slice(combo.indexOf("+") + 1)]
    : ["", combo];
  return {
    key: key.length === 1 ? key.toLowerCase() : key,
    ctrlKey: modifier === "Ctrl",
    metaKey: modifier === "Meta",
    altKey: modifier === "Alt",
    shiftKey: key === "?",
  };
};

describe("shortcuts", () => {
  it("lists the frozen combos and labels", () => {
    expect(SHORTCUTS.map((s) => [s.id, s.keys])).toEqual([
      ["focusSearch", ["/", "Ctrl+K", "Meta+K"]],
      ["openSheet", ["?"]],
      ["openSettings", ["Ctrl+,", "Meta+,"]],
      ["openHelp", ["F1"]],
      ["goSongs", ["Alt+1"]],
      ["goSetlists", ["Alt+2"]],
      ["close", ["Escape"]],
    ]);
    for (const s of SHORTCUTS) expect(EN).toHaveProperty(s.labelKey);
  });

  it.each(SHORTCUTS.flatMap((s) => s.keys.map((k) => [k, s.id] as const)))(
    "maps %s to %s",
    (combo, id) => {
      expect(matchShortcut(eventFor(combo), false)).toBe(id);
    },
  );

  it("leaves / and ? to text fields but keeps the combos there", () => {
    expect(matchShortcut(eventFor("/"), true)).toBeUndefined();
    expect(matchShortcut(eventFor("?"), true)).toBeUndefined();
    expect(matchShortcut(eventFor("Ctrl+K"), true)).toBe("focusSearch");
    expect(matchShortcut(eventFor("Escape"), true)).toBe("close");
  });

  it("matches the physical key under a Hebrew layout", () => {
    expect(
      matchShortcut({ key: "ל", code: "KeyK", ctrlKey: true }, false),
    ).toBe("focusSearch");
  });

  it("ignores extra modifiers and unrelated keys", () => {
    expect(matchShortcut({ key: "/", ctrlKey: true }, false)).toBeUndefined();
    expect(
      matchShortcut({ key: "K", ctrlKey: true, shiftKey: true }, false),
    ).toBeUndefined();
    expect(matchShortcut({ key: "1" }, false)).toBeUndefined();
    expect(matchShortcut({ key: "a" }, false)).toBeUndefined();
  });
});
