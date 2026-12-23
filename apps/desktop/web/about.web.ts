import { expect, test, type Page } from "@playwright/test";
import { openApp } from "./stub";

/** Sets what the stubbed updater answers, before the app loads. */
async function withUpdate(page: Page, value: unknown): Promise<void> {
  await page.addInitScript((v) => {
    (window as unknown as Record<string, unknown>).__SHIR_UPDATE__ = v;
  }, value);
}

async function openAbout(page: Page): Promise<void> {
  await page.getByTestId("about-open").click();
  await expect(page.getByTestId("about-dialog")).toBeVisible();
}

test.describe("About dialog (built frontend)", () => {
  test("up to date", async ({ page }) => {
    await withUpdate(page, null);
    await openApp(page);
    await openAbout(page);
    await expect(page.getByTestId("about-version")).toContainText("0.2.0-test");
    await page.getByTestId("about-check").click();
    await expect(page.getByTestId("about-status")).toHaveText(
      "You have the latest version.",
    );
    await expect(page.getByTestId("about-install")).toHaveCount(0);
  });

  test("update available", async ({ page }) => {
    await withUpdate(page, {
      version: "9.9.9",
      date: "2026-01-01T00:00:00Z",
      body: "Notes",
    });
    await openApp(page);
    await openAbout(page);
    await page.getByTestId("about-check").click();
    await expect(page.getByTestId("about-status")).toContainText("9.9.9");
    await expect(page.getByTestId("about-install")).toBeVisible();
  });

  test("check error", async ({ page }) => {
    await withUpdate(page, "error");
    await openApp(page);
    await openAbout(page);
    await page.getByTestId("about-check").click();
    await expect(page.getByTestId("about-status")).toHaveText(
      "Could not check for updates.",
    );
  });

  test("startup toggle persists across reload", async ({ page }) => {
    await openApp(page);
    await openAbout(page);
    const box = page.getByTestId("about-auto-check");
    await expect(box).toBeChecked();
    await box.uncheck();
    await page.reload();
    await page.waitForSelector('[data-testid="song-list"] button');
    await openAbout(page);
    await expect(page.getByTestId("about-auto-check")).not.toBeChecked();
  });

  test("Hebrew dialog is right-to-left and mirrored", async ({ page }) => {
    await openApp(page);
    await page.getByTestId("locale-he").click();
    await openAbout(page);
    const dialog = page.getByTestId("about-dialog");
    expect(await dialog.evaluate((el) => getComputedStyle(el).direction)).toBe(
      "rtl",
    );
    expect(
      await dialog.evaluate((el) => getComputedStyle(el).textAlign),
    ).toMatch(/^(start|right)$/);
    const box = await dialog.boundingBox();
    const actions = await page.getByTestId("about-close").boundingBox();
    const check = await page.getByTestId("about-check").boundingBox();
    expect(box).not.toBeNull();
    // In RTL the first action sits to the right of the last one.
    expect(check!.x).toBeGreaterThan(actions!.x);
  });
});
