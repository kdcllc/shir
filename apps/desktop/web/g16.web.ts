import { expect, test } from "@playwright/test";
import { openApp } from "./stub";

const WEBSITE = "https://kdcllc.github.io/";

test("the About link is handed to the system browser, not navigated to", async ({
  page,
}) => {
  // Records and blocks any request the webview itself would make to the site.
  const requested: string[] = [];
  await page.context().route(/kdcllc\.github\.io/, (route) => {
    requested.push(route.request().url());
    return route.abort();
  });
  await openApp(page);
  const before = page.url();
  await page.getByTestId("about-open").click();
  await page.getByTestId("about-website").click();

  const opened = () =>
    page.evaluate(
      () =>
        (window as unknown as { __openedUrls?: unknown[] }).__openedUrls ?? [],
    );
  await expect.poll(opened).toEqual([WEBSITE]);
  await expect(page.getByTestId("about-dialog")).toBeVisible();
  expect(page.url()).toBe(before);
  expect(page.context().pages()).toHaveLength(1);
  expect(requested).toEqual([]);
});

test("the tour ignores global shortcuts and closes on Escape from the rail", async ({
  page,
}) => {
  await openApp(page, { tour: true });
  const tour = page.getByTestId("tour");
  await expect(tour).toBeVisible();
  await expect(tour).toBeFocused();

  await page.keyboard.press("Control+,");
  await expect(page.getByTestId("settings-view")).toHaveCount(0);
  await expect(page.getByTestId("tab-songs")).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(tour).toBeVisible();

  const rail = page.getByTestId("nav-help");
  await rail.focus();
  await expect(rail).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(tour).toHaveCount(0);

  // The same key press works once the tour is closed.
  await page.keyboard.press("Control+,");
  await expect(page.getByTestId("settings-view")).toBeVisible();
});

for (const width of [1280, 800]) {
  test(`the nav rail is --rail-width wide at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await openApp(page);
    const { token, rootSize } = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      return {
        token: style.getPropertyValue("--rail-width").trim(),
        rootSize: parseFloat(style.fontSize),
      };
    });
    expect(token).toBe("5.5rem");
    const rail = await page.getByTestId("nav-rail").boundingBox();
    expect(rail).not.toBeNull();
    expect(rail!.width).toBeCloseTo(5.5 * rootSize, 1);
  });
}
