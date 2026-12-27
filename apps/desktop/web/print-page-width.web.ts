import { expect, test } from "@playwright/test";
import { DENSE, openApp, openSong } from "./stub";

// The viewer's printed song fits the page. `chordOverlaps`,
// `freezableResizeObserver` and `settle` are copies of print-a11y.web.ts's.

/** Pairs of intersecting chord boxes. */
const chordOverlaps = (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const boxes = [
      ...document.querySelectorAll("[data-song] [data-chord-box]"),
    ].map((el) => el.getBoundingClientRect());
    return boxes.flatMap((a, i) =>
      boxes
        .slice(i + 1)
        .filter(
          (b) =>
            a.left < b.right - 0.5 &&
            b.left < a.right - 0.5 &&
            a.top < b.bottom - 0.5 &&
            b.top < a.bottom - 0.5,
        ),
    ).length;
  });

/** Lets a test stop every later ResizeObserver callback (`__freezeResize`). */
const freezableResizeObserver = () => {
  const Native = window.ResizeObserver;
  window.ResizeObserver = class extends Native {
    constructor(callback: ResizeObserverCallback) {
      super((entries, observer) => {
        if (!("__freezeResize" in window)) callback(entries, observer);
      });
    }
  };
};

/** Resolves after layout and the resize observations that follow it. */
const settle = (page: import("@playwright/test").Page) =>
  page.evaluate(async () => {
    await document.fonts.ready;
    for (let i = 0; i < 3; i++)
      await new Promise((done) => requestAnimationFrame(done));
  });

/** Prints (`beforeprint`, then print media) and checks the song fits the page. */
async function expectPrintFits(page: import("@playwright/test").Page) {
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await page.emulateMedia({ media: "print" });
  await settle(page);
  const { scrollWidth, pageWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    pageWidth: window.innerWidth,
  }));
  expect(scrollWidth, "scrollWidth").toBeLessThanOrEqual(pageWidth);
  const song = await page.locator("[data-song]").boundingBox();
  expect(song).not.toBeNull();
  // Physical edges: the same in either direction.
  expect(song!.x, "song left edge").toBeGreaterThanOrEqual(0);
  // 180mm is 680.31px: a 680px window rounds it off, hence the half pixel.
  expect(song!.x + song!.width, "song right edge").toBeLessThan(
    pageWidth + 0.5,
  );
  const pane = await page.getByTestId("song-pane").boundingBox();
  expect(pane).not.toBeNull();
  expect(Math.abs(pane!.width - pageWidth), "pane width").toBeLessThanOrEqual(
    1,
  );
  expect(await chordOverlaps(page), "overlaps").toBe(0);
  await expectCompactFirstLine(page);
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

async function openDense(
  page: import("@playwright/test").Page,
  width: number,
  view: "songs" | "settings",
) {
  await page.setViewportSize({ width, height: 900 });
  await openApp(page);
  await openSong(page, DENSE.title);
  await settle(page);
  if (view === "settings") {
    await page.getByTestId("nav-settings").click();
    await expect(page.getByTestId("settings-view")).toBeVisible();
    await settle(page);
  }
}

test.describe("printed page width (built frontend)", () => {
  for (const width of [680, 800, 1100]) {
    for (const view of ["songs", "settings"] as const) {
      test(`the song fits the page from ${view} at ${width}px`, async ({
        page,
      }) => {
        await openDense(page, width, view);
        await expectPrintFits(page);
      });
    }
  }

  test("the song fits the page at 680px with the ResizeObserver frozen", async ({
    page,
  }) => {
    await page.addInitScript(freezableResizeObserver);
    await openDense(page, 680, "songs");
    await page.evaluate(() => Object.assign(window, { __freezeResize: true }));
    await expectPrintFits(page);
  });
});
