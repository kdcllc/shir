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

  const bodyText = (id: string, locale: "en" | "he") =>
    JSON.stringify(HELP_TOPICS.find((t) => t.id === id)!.body[locale]);

  it("words the AI import cancel like the Stop button", () => {
    const en = bodyText("ai-import", "en");
    const he = bodyText("ai-import", "he");
    expect(en).toContain("Stop");
    expect(he).toContain("לעצור");
    for (const text of [en, he]) {
      expect(text).not.toContain("cancel while it runs");
      expect(text).not.toContain("לבטל בזמן ההרצה");
    }
  });

  it("describes the quiet model check and names Test and Refresh", () => {
    const en = bodyText("ollama", "en");
    const he = bodyText("ollama", "he");
    expect(en).toContain("quietly");
    expect(en).toContain(
      "only after you press Test connection or Refresh models",
    );
    expect(en).not.toContain("does not contact Ollama until");
    expect(he).toContain("בשקט");
    expect(he).toContain(
      "רק אחרי לחיצה על „לבדוק חיבור” או „לרענן את רשימת המודלים”",
    );
    expect(he).not.toContain("לא פונה אל Ollama עד");
  });
});
