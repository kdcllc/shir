import { describe, expect, it } from "vitest";
import { HELP_TOPICS } from "../help/topics";
import { EN } from "./en";
import { HE } from "./he";

const en = EN as Record<string, string>;
const he = HE as Record<string, string>;

/** A Hebrew letter joined to a Latin word by an ASCII hyphen (maqaf U+05BE is required). */
const HYPHEN_PREFIX = /[\u05D0-\u05EA]-[A-Za-z]/u;

const NEW_EN = {
  aboutDeveloper: "Developed by King David Consulting LLC (kdcllc)",
  aboutWebsite: "kdcllc.github.io",
  aboutWebsiteLabel:
    "Visit the King David Consulting LLC website (opens in your browser)",
  settingsNotOllama: "That address answered, but it is not an Ollama server.",
  localModelNeedsText:
    "Running a local model needs the song's text. Choose “Extract the text from a document” to run it here.",
};

/** Every Hebrew string of the help topics, serialized per topic. */
const helpTexts = HELP_TOPICS.map((t): [string, string] => [
  t.id,
  JSON.stringify([t.title.he, t.keywords.he, t.body.he]),
]);

describe("g16 i18n", () => {
  it("the hyphen guard fires on a bad value and passes a maqaf", () => {
    expect("ל-PDF").toMatch(HYPHEN_PREFIX);
    expect("ל\u05BEPDF").not.toMatch(HYPHEN_PREFIX);
  });

  it("no HE string joins a Hebrew prefix to Latin with an ASCII hyphen", () => {
    expect(Object.entries(he).filter(([, v]) => HYPHEN_PREFIX.test(v))).toEqual(
      [],
    );
  });

  it("no Hebrew help text joins a Hebrew prefix to Latin with an ASCII hyphen", () => {
    expect(helpTexts.length).toBeGreaterThan(0);
    expect(helpTexts.filter(([, v]) => HYPHEN_PREFIX.test(v))).toEqual([]);
  });

  it("every URL in a HE string is wrapped in a bidi isolate", () => {
    const urls = Object.entries(he).flatMap(([key, v]) =>
      [...v.matchAll(/https?:\/\/[^\s\u2066-\u2069]+/g)].map((m) => ({
        key,
        before: v.charAt(m.index - 1),
        after: v.charAt(m.index + m[0].length),
      })),
    );
    expect(urls.map((u) => u.key)).toContain("aboutPrivacy");
    expect(
      urls.filter(
        (u) => !/^[\u2066-\u2068]$/.test(u.before) || u.after !== "\u2069",
      ),
    ).toEqual([]);
  });

  it.each(Object.entries(NEW_EN))("has %s in EN and HE", (key, value) => {
    expect(en[key]).toBe(value);
    expect(he[key]?.trim()).toBeTruthy();
  });

  // Split so that a source search for the dead names finds nothing.
  it.each(["no" + "Results", "sidebar" + "Views"])(
    "dropped the dead key %s",
    (key) => {
      expect(en).not.toHaveProperty(key);
      expect(he).not.toHaveProperty(key);
    },
  );
});
