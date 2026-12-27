import { describe, expect, it } from "vitest";
import { searchTopics } from "./search";
import type { HelpTopic } from "./topics";

const topic = (
  id: string,
  title: string,
  keywords: string[],
  text: string,
): HelpTopic => ({
  id,
  title: { en: title, he: title },
  keywords: { en: keywords, he: keywords },
  body: {
    en: [{ kind: "steps", items: [text] }],
    he: [{ kind: "steps", items: [text] }],
  },
});

const topics = [
  topic("body", "One", [], "about Chords"),
  topic("keyword", "Two", ["chords"], "x"),
  topic("title", "CHORDS", [], "x"),
  topic("song", "שיר", [], "x"),
];
const ids = (q: string) => searchTopics(topics, q, "en").map((t) => t.id);

describe("searchTopics", () => {
  it("ranks title over keyword over body, ignoring case", () => {
    expect(ids("chords")).toEqual(["title", "keyword", "body"]);
  });

  it("ignores niqqud in the query and in the text", () => {
    expect(ids("שִׁיר")).toEqual(["song"]);
    const pointed = [topic("p", "שִׁיר", [], "x")];
    expect(searchTopics(pointed, "שיר", "he")).toHaveLength(1);
  });

  it("returns all in defined order for an empty query", () => {
    expect(ids("  ")).toEqual(["body", "keyword", "title", "song"]);
  });

  it("returns nothing without a match", () => {
    expect(ids("zzz")).toEqual([]);
  });
});
