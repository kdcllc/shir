import { expect, test, type Page } from "@playwright/test";
import { enableStartupUpdate, KEYED, openApp, openSong } from "./stub";

/** window.print is a no-op so the print root stays mounted for inspection. */
async function stubPrint(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.print = () => undefined;
  });
}

async function openHebrewSong(page: Page): Promise<void> {
  await openApp(page);
  await page.getByTestId("locale-he").click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await openSong(page, KEYED.title);
}

test.describe("g13 combined UI (built frontend)", () => {
  test("Hebrew: figures are ltr, the tooltip avoids the chord and nothing shifts", async ({
    page,
  }) => {
    await openHebrewSong(page);
    const strip = page.getByTestId("song-diagrams");
    await expect(strip).toBeVisible();
    const dirs = await strip
      .locator("figure")
      .evaluateAll((els) => els.map((e) => e.getAttribute("dir")));
    expect(dirs.length).toBeGreaterThan(0);
    expect(dirs.every((d) => d === "ltr")).toBe(true);

    const song = page.locator("[data-song]").first();
    const boxes = () =>
      song
        .locator("[data-chord-box]")
        .evaluateAll((els) =>
          els.map((e) => JSON.stringify(e.getBoundingClientRect())),
        );
    const before = await boxes();
    const chord = song.locator("[data-chord]").first();
    await chord.focus();
    const tip = page.getByRole("tooltip");
    await expect(tip).toBeVisible();
    const t = (await tip.boundingBox())!;
    const c = (await chord.boundingBox())!;
    const overlaps =
      t.x < c.x + c.width &&
      c.x < t.x + t.width &&
      t.y < c.y + c.height &&
      c.y < t.y + t.height;
    expect(overlaps).toBe(false);
    expect(await boxes()).toEqual(before);
  });

  test("About shows Install for an available update", async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as Record<string, unknown>).__SHIR_UPDATE__ = {
        version: "9.9.9",
        date: "2026-01-01T00:00:00Z",
        body: "Notes",
      };
    });
    await openApp(page);
    await page.getByTestId("about-open").click();
    await expect(page.getByTestId("about-dialog")).toBeVisible();
    await page.getByTestId("about-check").click();
    await expect(page.getByTestId("about-install")).toBeVisible();
  });

  test("print media hides the banner and the About dialog without an export", async ({
    page,
  }) => {
    await enableStartupUpdate(page);
    await openApp(page);
    const banner = page.getByTestId("update-banner");
    await expect(banner).toBeVisible({ timeout: 2_000 });
    await page.getByTestId("about-open").click();
    const about = page.getByTestId("about-dialog");
    await expect(about).toBeVisible();
    await page.emulateMedia({ media: "print" });
    for (const el of [banner, about]) {
      await expect(el).toBeHidden();
      // A child of a hidden box keeps its own display, so read the chrome box.
      expect(
        await el.evaluate(
          (n) => getComputedStyle(n.closest("[data-ui-chrome]") ?? n).display,
        ),
      ).toBe("none");
    }
  });

  test("print media hides screen chrome and shows the print strip", async ({
    page,
  }) => {
    await stubPrint(page);
    await enableStartupUpdate(page);
    await openApp(page);
    await openSong(page, KEYED.title);
    // Mount the banner (startup check, delay shortened) and the About dialog first.
    // The timeout is below the 5 s default delay, so a real wait fails here.
    const banner = page.getByTestId("update-banner");
    await expect(banner).toBeVisible({ timeout: 2_000 });
    await page.getByTestId("song-diagrams").waitFor();
    await page.getByTestId("about-open").click();
    const about = page.getByTestId("about-dialog");
    await expect(about).toBeVisible();
    // Any pointer or key input after print() tears the print root down, so start the
    // export with a DOM click (no input event) while the dialog is open.
    await page
      .getByTestId("song-export-pdf")
      .evaluate((el) => (el as HTMLElement).click());
    const printStrip = page.locator(
      '[data-print-root] [data-diagram-strip="print"]',
    );
    await printStrip.first().waitFor({ state: "attached" });
    await page
      .locator("[data-song]")
      .first()
      .locator("[data-chord]")
      .first()
      .focus();
    await expect(page.getByRole("tooltip")).toBeVisible();
    await expect(banner).toBeVisible();
    await expect(about).toBeVisible();
    await page.emulateMedia({ media: "print" });
    await expect(banner).toBeHidden();
    await expect(about).toBeHidden();
    // Hidden by the print rule for chrome, not by chance: the nearest chrome
    // ancestor (or the element itself) must compute to display none.
    for (const el of [banner, about]) {
      expect(
        await el.evaluate(
          (n) => getComputedStyle(n.closest("[data-ui-chrome]") ?? n).display,
        ),
      ).toBe("none");
    }
    await expect(printStrip.first()).toBeVisible();
    await expect(page.getByTestId("song-diagrams")).toBeHidden();
    await expect(page.getByTestId("about-open")).toBeHidden();
    const shown = await page.evaluate(() =>
      [...document.querySelectorAll("[data-chord-popover]")]
        .map((el) => getComputedStyle(el).display)
        .filter((d) => d !== "none"),
    );
    expect(shown).toEqual([]);
    // Every chrome element is hidden in print, and the print strip is not chrome.
    const chromeShown = await page.evaluate(() =>
      [...document.querySelectorAll("[data-ui-chrome]")]
        .map((el) => getComputedStyle(el).display)
        .filter((d) => d !== "none"),
    );
    expect(chromeShown).toEqual([]);
  });
});
