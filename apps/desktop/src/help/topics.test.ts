import { describe, expect, it } from "vitest";
import { SHORTCUTS } from "../shortcuts";
import { HELP_TOPICS } from "./topics";

describe("HELP_TOPICS", () => {
  it("has at least 8 topics with unique ids", () => {
    const ids = HELP_TOPICS.map((t) => t.id);
    expect(ids.length).toBeGreaterThanOrEqual(8);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(["en", "he"] as const)("is complete in %s", (locale) => {
    for (const topic of HELP_TOPICS) {
      expect(topic.title[locale].trim()).not.toBe("");
      expect(topic.body[locale].length).toBeGreaterThan(0);
      expect(topic.keywords[locale].length).toBeGreaterThan(0);
    }
  });

  it.each(["en", "he"] as const)("covers Ollama setup in %s", (locale) => {
    const text = JSON.stringify(
      HELP_TOPICS.find((t) => t.id === "ollama")!.body[locale],
    );
    expect(text).toContain("11434");
    expect(text).toContain("`ollama pull llama3.2`");
  });

  it("lists every shortcut in the shortcuts topic", () => {
    const refs = HELP_TOPICS.find((t) => t.id === "shortcuts")!.body.en.flatMap(
      (b) => (b.kind === "shortcut" ? [b.id] : []),
    );
    expect(refs).toEqual(SHORTCUTS.map((s) => s.id));
  });
});
