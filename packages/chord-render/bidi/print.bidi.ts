import { expect, test } from "@playwright/test";
import {
  anchorEdgeErrors,
  chordTexts,
  golden,
  goldenChords,
  measure,
  open,
  overlapCount,
  overlapPass,
} from "./helpers";

// F29: the print rule must win the cascade in a real engine. `[data-ui-chrome]` ties on
// specificity with a component class that sets `display: flex`, so the test adds such a class
// AFTER the bundled CSS: only `!important` keeps the chrome hidden.
for (const editing of [false, true]) {
  test(`F29 print media hides every [data-ui-chrome], song lines stay visible (${editing ? "editing" : "read-only"})`, async ({
    page,
  }) => {
    await open(page, "he_plain", { width: 720, editing });
    await page.addStyleTag({
      content: ".chrome-probe { display: flex; }",
    });
    await page.evaluate(() => {
      document.querySelector("[data-ui-chrome]")?.classList.add("chrome-probe");
      const extra = document.createElement("div");
      extra.setAttribute("data-ui-chrome", "");
      extra.className = "chrome-probe";
      document.body.append(extra);
    });
    // Screen media: the probe class wins, so the chrome is displayed.
    const screen = await page.evaluate(() =>
      [...document.querySelectorAll("[data-ui-chrome]")].map(
        (el) => getComputedStyle(el).display,
      ),
    );
    expect(screen).toEqual(["flex", "flex"]);

    await page.emulateMedia({ media: "print" });
    const chrome = await page.evaluate(() =>
      [...document.querySelectorAll("[data-ui-chrome]")].map(
        (el) => getComputedStyle(el).display,
      ),
    );
    expect(chrome).toEqual(["none", "none"]);

    const song = golden("he_plain");
    const shown = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('[data-line="lyric"]')].map(
        (el) => {
          const r = el.getBoundingClientRect();
          return {
            display: getComputedStyle(el).display,
            visible: r.width > 0 && r.height > 0,
          };
        },
      ),
    );
    expect(shown.length).toBeGreaterThan(0);
    for (const line of shown) {
      expect(line.display).not.toBe("none");
      expect(line.visible).toBe(true);
    }
    expect(await chordTexts(page)).toEqual(goldenChords(song));
  });
}

/**
 * The first lyric line's chords sit on one row, no further apart than the overlap pass's
 * gap (4px) plus 2px: the padding is only what the overlaps need.
 */
async function expectCompactFirstLine(page: import("@playwright/test").Page) {
  const rects = await page.evaluate(() =>
    [
      ...document
        .querySelector('[data-song] [data-line="lyric"]')!
        .querySelectorAll("[data-chord-box]"),
    ].map((el) => {
      const { x, y, width } = el.getBoundingClientRect();
      return { x, y, width };
    }),
  );
  expect(rects.length).toBeGreaterThan(5);
  const sorted = [...rects].sort((a, b) => a.x - b.x);
  const gaps = sorted
    .slice(1)
    .map((r, i) => r.x - (sorted[i]!.x + sorted[i]!.width));
  const tops = rects.map((r) => r.y);
  expect(
    Math.max(...tops) - Math.min(...tops),
    `one row; gaps ${gaps.map((g) => g.toFixed(1)).join(",")}`,
  ).toBeLessThan(1);
  expect(Math.max(...gaps), `gaps ${gaps.join(",")}`).toBeLessThanOrEqual(6);
}

// RO live: same resize and print sequence, with observations delivered.
test("a dense song's first line stays compact in print, ResizeObserver live", async ({
  page,
}) => {
  await open(page, "dense_chords", { width: 1100 });
  await page.setViewportSize({ width: 800, height: 900 });
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(done)));
  await expectCompactFirstLine(page);
  expect(overlapCount(await measure(page, golden("dense_chords")))).toBe(0);
});

// Printing does not wait for ResizeObserver: with it frozen, the print handlers alone must
// pin the song to the printable width and re-pad there.
test("a dense song is re-laid out at the printable width in print, ResizeObserver frozen", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const Native = window.ResizeObserver;
    window.ResizeObserver = class extends Native {
      constructor(callback: ResizeObserverCallback) {
        super((entries, observer) => {
          if (!("__freezeResize" in window)) callback(entries, observer);
        });
      }
    };
  });
  await open(page, "dense_chords", { width: 1100 });
  const width = () =>
    page.evaluate(
      () =>
        document.querySelector("[data-song]")!.getBoundingClientRect().width,
    );
  const screenWidth = await width();
  const passes = await overlapPass(page);
  await page.evaluate(() => Object.assign(window, { __freezeResize: true }));
  await page.setViewportSize({ width: 800, height: 900 });
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(done)));

  // 180mm at 96 px per inch.
  expect(Math.abs((await width()) - (180 / 25.4) * 96)).toBeLessThan(1);
  expect(await overlapPass(page)).toBeGreaterThan(passes);
  const song = golden("dense_chords");
  const lines = await measure(page, song);
  expect(overlapCount(lines)).toBe(0);
  await expectCompactFirstLine(page);
  const errors = anchorEdgeErrors(song, lines);
  expect(errors.length).toBeGreaterThan(5);
  expect(errors.filter((e) => !(e.error <= 2))).toEqual([]);

  await page.emulateMedia({ media: "screen" });
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  expect(await width()).toBe(screenWidth);
  expect(overlapCount(await measure(page, song))).toBe(0);
});
