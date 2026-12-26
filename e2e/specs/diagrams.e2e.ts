import { $, $$, browser, expect } from "@wdio/globals";
import { relaunch, tid, waitForShell } from "../src/harness";
import { LANGS } from "../src/launch";
import { documentLocale, textsOf } from "../src/ui";

// Bundled seed song (packages/test-fixtures/fixtures/en_plain.cho); the title is unique in the seed library.
const TITLE = "Morning Light";
const CHORDS = ["C", "G", "Am", "F", "Dm"];

const CARDS = '[data-testid="song-diagrams"] [data-chord-diagram]';
const CHORD = '[data-testid="song-pane"] bdi.chord[data-chord]';
const TAB_CAP = 60;

/** Opens the probe song from the list and waits for its header. */
async function openProbe(): Promise<void> {
  const texts = await textsOf("song-item");
  const index = texts.findIndex((t) => t.includes(TITLE));
  if (index < 0) throw new Error(`song ${TITLE} is not listed`);
  expect(texts.filter((t) => t.includes(TITLE))).toHaveLength(1);
  await (await $$('[data-testid="song-item"]'))[index]!.click();
  await expect(tid("song-title")).toHaveText(TITLE);
}

interface Card {
  chord: string;
  caption: string;
  hasSvg: boolean;
  dir: string;
}

/** Caption, direction and drawn size of every diagram card. */
async function cards(): Promise<Card[]> {
  return browser.execute((sel: string) => {
    return Array.from(document.querySelectorAll(sel)).map((el) => {
      const svg = el.querySelector("svg");
      const r = svg?.getBoundingClientRect();
      return {
        chord: el.getAttribute("data-chord-diagram") ?? "",
        caption: (el.querySelector("figcaption")?.textContent ?? "").trim(),
        hasSvg: r !== undefined && r.width > 0 && r.height > 0,
        dir: el.getAttribute("dir") ?? "",
      };
    });
  }, CARDS);
}

async function waitForCards(count: number): Promise<void> {
  await browser.waitUntil(async () => (await cards()).length === count, {
    timeout: 15_000,
    timeoutMsg: `the strip never listed ${count} diagrams`,
  });
}

describe("chord diagram strip (English)", () => {
  before(async () => {
    await waitForShell();
    await openProbe();
  });

  it("shows one drawn diagram per distinct chord", async () => {
    await tid("song-diagrams").waitForExist({ timeout: 15_000 });
    await waitForCards(CHORDS.length);
    const list = await cards();
    expect(list.map((c) => c.chord).sort()).toEqual([...CHORDS].sort());
    expect(list.every((c) => c.hasSvg)).toBe(true);
  });

  it("changes the first caption when transposing up", async () => {
    const before = (await cards())[0]!.caption;
    expect(before).toBe("C");
    await tid("transpose-up").click();
    await browser.waitUntil(
      async () => ["C#", "Db"].includes((await cards())[0]?.caption ?? ""),
      {
        timeout: 10_000,
        timeoutMsg: "the first diagram caption is not the transposed chord",
      },
    );
    await tid("reset-view").click();
    await browser.waitUntil(
      async () => (await cards())[0]?.caption === before,
      { timeout: 10_000 },
    );
  });

  it("opens a diagram popover when Tab reaches a chord in the sheet", async () => {
    let onChord = false;
    for (let press = 0; press < TAB_CAP && !onChord; press++) {
      await browser.keys("Tab");
      onChord = await browser.execute(
        (sel: string) => document.activeElement?.matches(sel) === true,
        CHORD,
      );
    }
    if (!onChord) {
      throw new Error(`no chord was focused after ${TAB_CAP} Tab presses`);
    }
    const pop = $('[role="tooltip"][data-chord-popover]');
    await pop.waitForExist({ timeout: 10_000 });
    await expect(pop.$("svg")).toExist();
  });

  it("hides the strip, keeps it hidden after a restart, and shows it again", async () => {
    await tid("diagram-toggle").click();
    await tid("song-diagrams").waitForExist({ reverse: true, timeout: 10_000 });
    await relaunch({ lang: LANGS.en });
    await openProbe();
    await tid("diagram-toggle").waitForExist({ timeout: 10_000 });
    expect(await tid("song-diagrams").isExisting()).toBe(false);
    await tid("diagram-toggle").click();
    await tid("song-diagrams").waitForExist({ timeout: 10_000 });
    await waitForCards(CHORDS.length);
  });
});

describe("chord diagram strip (Hebrew)", () => {
  before(async () => {
    await relaunch({ lang: LANGS.he, fresh: true });
    await openProbe();
  });

  it("is RTL while every diagram figure stays LTR", async () => {
    expect((await documentLocale()).dir).toBe("rtl");
    await tid("song-diagrams").waitForExist({ timeout: 15_000 });
    await waitForCards(CHORDS.length);
    const list = await cards();
    expect(list.every((c) => c.dir === "ltr" && c.hasSvg)).toBe(true);
  });
});
