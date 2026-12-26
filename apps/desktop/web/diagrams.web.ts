import { expect, test, type Page } from "@playwright/test";
import { HEBREW, KEYED, openApp, openSong } from "./stub";

/** window.print is a no-op so the print root stays mounted for inspection. */
async function stubPrint(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.print = () => undefined;
  });
}

const strip = (page: Page) => page.getByTestId("song-diagrams");

test.describe("chord diagrams (built frontend)", () => {
  test("strip SVGs render with real size and follow transpose", async ({
    page,
  }) => {
    await openApp(page);
    await openSong(page, KEYED.title);
    await expect(strip(page)).toBeVisible();
    const svgs = strip(page).locator("svg");
    await expect(svgs.first()).toBeVisible();
    const count = await svgs.count();
    expect(count).toBeGreaterThan(1);
    for (let i = 0; i < count; i++) {
      const box = await svgs.nth(i).boundingBox();
      expect(box?.width ?? 0).toBeGreaterThan(0);
      expect(box?.height ?? 0).toBeGreaterThan(0);
    }
    const before = await strip(page).textContent();
    await page.getByTestId("transpose-up").click();
    await page.getByTestId("transpose-up").click();
    await expect.poll(() => strip(page).textContent()).not.toBe(before);
  });

  test("print media shows the print strip and hides the screen strip and popover", async ({
    page,
  }) => {
    await stubPrint(page);
    await openApp(page);
    await openSong(page, KEYED.title);
    // The popover check runs before the export: the export print layout hides the
    // whole app, which blurs the chord and removes the popover.
    await page.locator("[data-song] [data-chord]").first().focus();
    await expect(page.getByRole("tooltip")).toBeVisible();
    await page.emulateMedia({ media: "print" });
    const popovers = await page.evaluate(() =>
      [...document.querySelectorAll("[data-chord-popover]")].map(
        (el) => getComputedStyle(el).display,
      ),
    );
    expect(popovers.length).toBeGreaterThan(0);
    expect(popovers.filter((d) => d !== "none")).toEqual([]);
    await page.emulateMedia({ media: "screen" });
    await page.getByTestId("song-export-pdf").click();
    await page.waitForSelector(
      '[data-print-root] [data-diagram-strip="print"]',
      {
        state: "attached",
      },
    );
    await page.emulateMedia({ media: "print" });
    await expect(
      page.locator('[data-print-root] [data-diagram-strip="print"]').first(),
    ).toBeVisible();
    await expect(page.getByTestId("song-diagrams")).toBeHidden();
    await expect(page.getByTestId("diagram-toggle")).toBeHidden();
  });

  for (const locale of ["en", "he"] as const) {
    test(`print: a Hebrew song's strip runs right-to-left (${locale} interface)`, async ({
      page,
    }) => {
      await stubPrint(page);
      await openApp(page);
      if (locale === "he") {
        await page.getByTestId("locale-he").click();
        await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      }
      await openSong(page, HEBREW.title);
      await page.getByTestId("song-export-pdf").click();
      const cards = page.locator(
        '[data-print-root] [data-diagram-strip="print"] [data-diagram-card]',
      );
      await cards.nth(1).waitFor({ state: "attached" });
      await page.emulateMedia({ media: "print" });
      await expect(cards.first()).toBeVisible();
      const first = (await cards.nth(0).boundingBox())!;
      const second = (await cards.nth(1).boundingBox())!;
      expect(first.x).toBeGreaterThan(second.x);
    });
  }

  test("hiding the strip removes it from print", async ({ page }) => {
    await stubPrint(page);
    await openApp(page);
    await openSong(page, KEYED.title);
    await page.getByTestId("diagram-toggle").click();
    await expect(strip(page)).toHaveCount(0);
    await page.getByTestId("song-export-pdf").click();
    await page.waitForSelector("[data-print-root] [data-song]", {
      state: "attached",
    });
    await expect(page.locator('[data-diagram-strip="print"]')).toHaveCount(0);
  });

  test("Hebrew layout: strip follows the inline direction, diagrams stay ltr", async ({
    page,
  }) => {
    await openApp(page);
    await openSong(page, KEYED.title);
    await page.getByTestId("locale-toggle").getByRole("button").first().click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    const cards = strip(page).locator("[data-diagram-card]");
    await expect(cards.first()).toBeVisible();
    const first = await cards.nth(0).boundingBox();
    const second = await cards.nth(1).boundingBox();
    expect(first!.x).toBeGreaterThan(second!.x);
    const dirs = await strip(page).evaluate((el) =>
      [...el.querySelectorAll("svg")].map((s) => getComputedStyle(s).direction),
    );
    expect(dirs.length).toBeGreaterThan(0);
    expect(dirs.every((d) => d === "ltr")).toBe(true);
  });
});
