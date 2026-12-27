import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { DENSE, HEBREW, KEYED, openApp, openSong } from "./stub";

// Regenerates the site's screenshots from the real frontend with a stubbed Tauri
// backend. Every song shown comes from stub.ts (original text only).
const OUT = resolve(import.meta.dirname, "../../site/public/screenshots");
type Lang = "en" | "he";

async function settle(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => {
    const passes = [...document.querySelectorAll("[data-overlap-pass]")];
    // A shown song must have reported a pass; views without a song have none to wait for.
    if (document.querySelector("[data-song]") && passes.length === 0) {
      return false;
    }
    return passes.every(
      (el) => Number(el.getAttribute("data-overlap-pass")) >= 1,
    );
  });
}

async function start(page: Page, lang: Lang): Promise<void> {
  await openApp(page);
  if (lang === "he") {
    // The stub seeds shir.locale=en on every load; switch through the UI.
    await page.getByTestId("locale-he").click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  } else {
    await page.evaluate(() => localStorage.setItem("shir.locale", "en"));
  }
}

async function shot(page: Page, name: string, lang: Lang): Promise<void> {
  await settle(page);
  await page.screenshot({ path: `${OUT}/${name}-${lang}.png` });
}

const songTitle = (lang: Lang): string =>
  lang === "he" ? HEBREW.title : KEYED.title;

for (const lang of ["en", "he"] as const) {
  test.describe(lang, () => {
    test(`library-${lang}`, async ({ page }) => {
      await start(page, lang);
      await openSong(page, songTitle(lang));
      await shot(page, "library", lang);
    });

    test(`diagrams-${lang}`, async ({ page }) => {
      await start(page, lang);
      await openSong(page, songTitle(lang));
      await expect(page.getByTestId("song-diagrams")).toBeVisible();
      // The popover opens below its chord: hover the chord that ends the last
      // lyric line, so it opens past the text and covers no lyrics.
      await page
        .locator('[data-song] [data-line="lyric"]')
        .last()
        .locator("[data-chord]")
        .last()
        .hover();
      await expect(page.locator("[data-chord-popover]")).toBeVisible();
      await shot(page, "diagrams", lang);
    });

    test(`editor-${lang}`, async ({ page }) => {
      await start(page, lang);
      await openSong(page, songTitle(lang));
      await page.getByTestId("edit-song").click();
      await expect(page.getByTestId("editor-visual")).toBeVisible();
      await shot(page, "editor", lang);
    });

    test(`setlist-${lang}`, async ({ page }) => {
      await start(page, lang);
      await page.getByTestId("select-songs").click();
      for (const title of [KEYED.title, HEBREW.title, DENSE.title]) {
        await page
          .getByTestId("song-item")
          .filter({ hasText: title })
          .first()
          .click();
      }
      await page.getByTestId("add-selected-to-setlist").click();
      await page
        .getByTestId("add-to-setlist-name")
        .fill(lang === "he" ? "סט הערב" : "Evening set");
      await page.getByTestId("add-to-setlist-confirm").click();
      await page.getByTestId("select-done").click();
      await page.getByTestId("tab-setlists").click();
      await page.getByTestId("setlist-select").first().click();
      await expect(page.getByTestId("setlist-entry")).toHaveCount(3);
      await shot(page, "setlist", lang);
    });

    test(`about-${lang}`, async ({ page }) => {
      await page.addInitScript(() => {
        (window as unknown as Record<string, unknown>).__SHIR_UPDATE__ = null;
      });
      await start(page, lang);
      await openSong(page, songTitle(lang));
      await page.getByTestId("about-open").click();
      await expect(page.getByTestId("about-dialog")).toBeVisible();
      await page.getByTestId("about-check").click();
      await expect(page.getByTestId("about-status")).not.toBeEmpty();
      await shot(page, "about", lang);
    });
  });
}

// The g15 views, per theme. Written to the gitignored .shots folder, which later
// test runs do not wipe, so the site's screenshots are not touched.
const VIEWS_OUT = resolve(import.meta.dirname, ".shots/g15");

for (const lang of ["en", "he"] as const) {
  for (const theme of ["light", "dark"] as const) {
    test(`g15 views ${lang} ${theme}`, async ({ page }) => {
      await page.addInitScript((value) => {
        localStorage.setItem(
          "shir.settings",
          JSON.stringify({ theme: value, fontScale: 100 }),
        );
      }, theme);
      const capture = async (name: string) => {
        await settle(page);
        await page.screenshot({
          path: `${VIEWS_OUT}/${name}-${theme}-${lang}.png`,
        });
      };
      await start(page, lang);
      await openSong(page, songTitle(lang));
      await capture("songs");
      for (const view of ["settings", "help"] as const) {
        await page.getByTestId(`nav-${view}`).click();
        await expect(page.getByTestId(`${view}-view`)).toBeVisible();
        await capture(view);
      }
    });
  }

  test(`g15 tour ${lang}`, async ({ page }) => {
    await openApp(page, { tour: true });
    if (lang === "he") await page.getByTestId("locale-he").click();
    await expect(page.getByTestId("tour")).toBeVisible();
    await settle(page);
    await page.screenshot({ path: `${VIEWS_OUT}/tour-${lang}.png` });
  });
}
