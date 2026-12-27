import type { Locale } from "../i18n/locale";
import { SHORTCUTS } from "../shortcuts";
import type { HelpBlock, HelpTopic } from "./topics";

/** Lower-cased, without Hebrew points and cantillation marks or backticks. */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0591-\u05c7`]/g, "")
    .toLowerCase();
}

function blockText(block: HelpBlock): string {
  switch (block.kind) {
    case "steps":
      return block.items.join("\n");
    case "shortcut":
      return SHORTCUTS.find((s) => s.id === block.id)?.keys.join("\n") ?? "";
    default:
      return block.text;
  }
}

/**
 * Topics matching the query in the given locale: title matches first, then
 * keyword, then body matches. An empty query returns all in their own order.
 */
export function searchTopics(
  topics: readonly HelpTopic[],
  query: string,
  locale: Locale,
): HelpTopic[] {
  const needle = normalize(query.trim());
  if (needle === "") return [...topics];
  const has = (text: string) => normalize(text).includes(needle);
  const rank = (topic: HelpTopic): number => {
    if (has(topic.title[locale])) return 0;
    if (topic.keywords[locale].some(has)) return 1;
    if (topic.body[locale].some((b) => has(blockText(b)))) return 2;
    return 3;
  };
  return topics
    .map((topic) => ({ topic, score: rank(topic) }))
    .filter((r) => r.score < 3)
    .sort((a, b) => a.score - b.score)
    .map((r) => r.topic);
}
