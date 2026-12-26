import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { fontsInUse } from "./helpers";

async function openDiagrams(page: Page): Promise<void> {
  await page.goto("/?fixture=he_plain&diagrams=1&width=720");
  await page.waitForSelector('body[data-ready="1"]');
  expect(await fontsInUse(page)).toBe(true);
}

const boxRects = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("[data-chord-box]")].map((el) => {
      const r = el.getBoundingClientRect();
      return [r.x, r.y, r.width, r.height];
    }),
  );

async function tabToChord(page: Page): Promise<void> {
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    const onChord = await page.evaluate(
      () => document.activeElement?.hasAttribute("data-chord") ?? false,
    );
    if (onChord) return;
  }
  throw new Error("no chord reached by keyboard");
}

test("every strip card draws an svg with a non-zero box", async ({ page }) => {
  await openDiagrams(page);
  const boxes = await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        '[data-diagram-strip="screen"] [data-diagram-card] svg',
      ),
    ].map((el) => {
      const r = el.getBoundingClientRect();
      return { w: r.width, h: r.height };
    }),
  );
  expect(boxes.length).toBeGreaterThan(0);
  for (const b of boxes) {
    expect(b.w).toBeGreaterThan(0);
    expect(b.h).toBeGreaterThan(0);
  }
});

test("a figure is dir=ltr while the song is rtl", async ({ page }) => {
  await openDiagrams(page);
  const dirs = await page.evaluate(() => ({
    song: getComputedStyle(document.querySelector("[data-song]")!).direction,
    figures: [...document.querySelectorAll("figure[data-chord-diagram]")].map(
      (f) => [f.getAttribute("dir"), getComputedStyle(f).direction],
    ),
  }));
  expect(dirs.song).toBe("rtl");
  expect(dirs.figures.length).toBeGreaterThan(0);
  for (const f of dirs.figures) expect(f).toEqual(["ltr", "ltr"]);
});

test("keyboard focus on a chord shows the tooltip with an svg; Escape closes it", async ({
  page,
}) => {
  await openDiagrams(page);
  await tabToChord(page);
  const tip = page.locator("[data-chord-popover]");
  await expect(tip).toBeVisible();
  await expect(tip.locator("svg")).toHaveCount(1);
  const box = await tip.locator("svg").boundingBox();
  expect(box?.width).toBeGreaterThan(0);
  await expect(page.locator("[data-chord]:focus")).toHaveAttribute(
    "aria-describedby",
    (await tip.getAttribute("id")) ?? "",
  );
  await page.keyboard.press("Escape");
  await expect(tip).toHaveCount(0);
});

test("print media hides the screen strip and the popover, shows the print strip", async ({
  page,
}) => {
  await openDiagrams(page);
  await tabToChord(page);
  await expect(page.locator("[data-chord-popover]")).toBeVisible();
  await page.emulateMedia({ media: "print" });
  const shown = await page.evaluate(() => {
    const d = (sel: string) =>
      getComputedStyle(document.querySelector(sel)!).display;
    const r = document
      .querySelector('[data-diagram-strip="print"]')!
      .getBoundingClientRect();
    return {
      screen: d('[data-diagram-strip="screen"]'),
      popover: d("[data-chord-popover]"),
      print: d('[data-diagram-strip="print"]'),
      printVisible: r.width > 0 && r.height > 0,
    };
  });
  expect(shown.screen).toBe("none");
  expect(shown.popover).toBe("none");
  expect(shown.print).not.toBe("none");
  expect(shown.printVisible).toBe(true);
});

test("opening a popover does not move any chord box (B4)", async ({ page }) => {
  await openDiagrams(page);
  const before = await boxRects(page);
  expect(before.length).toBeGreaterThan(0);
  await tabToChord(page);
  await expect(page.locator("[data-chord-popover]")).toBeVisible();
  expect(await boxRects(page)).toEqual(before);
});

const LTR_SRC = "[C]Hello [G]world\n[Am]Second [F]line\n";
for (const [name, src] of [
  [
    "rtl",
    "{title: t}\n{direction: rtl}\n[Am]\u05E9\u05DC\u05D5\u05DD [F]\u05E2\u05D5\u05DC\u05DD\n[C]\u05E9\u05D9\u05E8 [G]\u05D8\u05D5\u05D1\n",
  ],
  ["ltr", LTR_SRC],
] as const) {
  test(`${name}: a line-initial chord popover stays inside the song box`, async ({
    page,
  }) => {
    await page.goto(`/?cho=${encodeURIComponent(src)}&diagrams=1&width=720`);
    await page.waitForSelector('body[data-ready="1"]');
    const chords = page.locator("[data-song] [data-chord]");
    const n = await chords.count();
    for (let i = 0; i < n; i++) {
      await chords.nth(i).focus();
      const r = await page.evaluate(() => {
        const song = document
          .querySelector("[data-song]")!
          .getBoundingClientRect();
        const tip = document
          .querySelector("[data-chord-popover]")!
          .getBoundingClientRect();
        return { sl: song.left, sr: song.right, tl: tip.left, tr: tip.right };
      });
      expect(r.tl).toBeGreaterThanOrEqual(r.sl - 1);
      expect(r.tr).toBeLessThanOrEqual(r.sr + 1);
    }
  });
}

// harness/strip.html loads DiagramStrip alone: no SongView CSS, so no global chrome rule.
async function openStrip(
  page: Page,
  dir: "rtl" | "ltr",
  variant: "screen" | "print",
): Promise<void> {
  await page.goto(`/strip.html?dir=${dir}&variant=${variant}`);
  await expect(page.locator("[data-diagram-card] svg").first()).toBeAttached();
}

test("a screen strip alone is not printed", async ({ page }) => {
  await openStrip(page, "ltr", "screen");
  const strip = page.locator('[data-diagram-strip="screen"]');
  await expect(strip).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(strip).toBeHidden();
});

for (const variant of ["screen", "print"] as const) {
  for (const dir of ["rtl", "ltr"] as const) {
    test(`${variant} strip flows ${dir}; each diagram stays ltr`, async ({
      page,
    }) => {
      await openStrip(page, dir, variant);
      if (variant === "print") await page.emulateMedia({ media: "print" });
      const cards = page.locator("[data-diagram-card]");
      const first = await cards.nth(0).boundingBox();
      const second = await cards.nth(1).boundingBox();
      if (!first || !second) throw new Error("cards not laid out");
      expect(first.y).toBe(second.y);
      if (dir === "rtl") expect(first.x).toBeGreaterThan(second.x);
      else expect(first.x).toBeLessThan(second.x);
      for (const el of await page.locator("figure[data-chord-diagram]").all()) {
        await expect(el).toHaveCSS("direction", "ltr");
      }
    });
  }
}

// The voicing buttons are UI chrome: they mirror with the interface direction (B8).
for (const dir of ["rtl", "ltr"] as const) {
  test(`${dir}: Previous and Next voicing buttons follow the direction`, async ({
    page,
  }) => {
    await openStrip(page, dir, "screen");
    const card = page.locator("[data-diagram-card]").first();
    const previous = await card
      .getByRole("button", { name: "Previous voicing" })
      .boundingBox();
    const next = await card
      .getByRole("button", { name: "Next voicing" })
      .boundingBox();
    if (!previous || !next) throw new Error("buttons not laid out");
    if (dir === "rtl") expect(previous.x).toBeGreaterThan(next.x);
    else expect(previous.x).toBeLessThan(next.x);
  });
}

test("the popover left is the clamped chord edge", async ({ page }) => {
  await openDiagrams(page);
  const chords = page.locator("[data-song] [data-chord]");
  const n = await chords.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    await chords.nth(i).focus();
    const r = await page.evaluate(() => {
      const song = document.querySelector<HTMLElement>("[data-song]")!;
      const chord = document.activeElement!;
      const tip = document.querySelector<HTMLElement>("[data-chord-popover]")!;
      const s = song.getBoundingClientRect();
      const c = chord.getBoundingClientRect();
      const line = chord.closest("[data-line]")!;
      const rtl = getComputedStyle(line).direction === "rtl";
      const w = tip.offsetWidth;
      const x = rtl ? c.right - s.left - w : c.left - s.left;
      return {
        left: parseFloat(tip.style.left),
        expected: Math.max(0, Math.min(x, song.clientWidth - w)),
      };
    });
    expect(Math.abs(r.left - r.expected)).toBeLessThan(0.5);
  }
});
