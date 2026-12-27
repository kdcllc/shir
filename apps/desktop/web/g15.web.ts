import { expect, test, type Locator, type Page } from "@playwright/test";
import { HE } from "../src/i18n/he";
import { STRINGS } from "../src/strings";
import { HEBREW, KEYED, openApp, openSong, type OllamaScript } from "./stub";

const html = (page: Page) => page.locator("html");

/** The element's box; fails when it is not rendered. */
async function box(target: Locator) {
  const b = await target.boundingBox();
  expect(b).not.toBeNull();
  return b!;
}

async function expectInViewport(page: Page, target: Locator): Promise<void> {
  const size = page.viewportSize()!;
  await expect
    .poll(async () => {
      const b = await box(target);
      return (
        b.x >= 0 &&
        b.y >= 0 &&
        b.x + b.width <= size.width + 0.5 &&
        b.y + b.height <= size.height + 0.5
      );
    })
    .toBe(true);
}

/** WCAG contrast of the song pane's text against the page background. */
const contrast = (page: Page) =>
  page.evaluate(() => {
    const ctx = document.createElement("canvas").getContext("2d")!;
    const rgba = (color: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data];
    };
    const background = (start: Element | null) => {
      for (let el = start; el !== null; el = el.parentElement) {
        const c = rgba(getComputedStyle(el).backgroundColor);
        if (c[3] === 255) return c;
      }
      // Nothing paints: the canvas follows the used color scheme.
      const probe = document.createElement("div");
      probe.style.backgroundColor = "Canvas";
      document.body.append(probe);
      const c = rgba(getComputedStyle(probe).backgroundColor);
      probe.remove();
      return c;
    };
    const lum = (c: number[]) => {
      const [r, g, b] = c.slice(0, 3).map((v) => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const el = document.querySelector('[data-testid="song-title"]')!;
    const bg = background(el);
    const a = lum(rgba(getComputedStyle(el).color));
    const b = lum(bg);
    return {
      ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
      background: b,
    };
  });

/** Every button in the set measures at least 24 by 24 CSS px. */
async function expectTargets(buttons: Locator): Promise<void> {
  const all = await buttons.all();
  expect(all.length).toBeGreaterThan(0);
  for (const target of all) {
    const b = await box(target);
    expect(b.width).toBeGreaterThanOrEqual(24);
    expect(b.height).toBeGreaterThanOrEqual(24);
  }
}

/**
 * WCAG contrast of an element's text (or placeholder) against the backgrounds
 * painted behind it, translucent layers composited.
 */
const textContrast = (target: Locator, pseudo?: "::placeholder") =>
  target.evaluate((el, pseudoElement) => {
    const ctx = document.createElement("canvas").getContext("2d")!;
    const paint = (color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
    };
    const lum = () => {
      const data = ctx.getImageData(0, 0, 1, 1).data;
      const [r, g, b] = [...data].slice(0, 3).map((v) => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const layers: string[] = [];
    for (let e: Element | null = el; e !== null; e = e.parentElement) {
      layers.unshift(getComputedStyle(e).backgroundColor);
    }
    paint("#fff");
    layers.forEach(paint);
    const background = lum();
    const color = getComputedStyle(el, pseudoElement ?? null).color;
    paint(color);
    const text = lum();
    return {
      color,
      ratio:
        (Math.max(text, background) + 0.05) /
        (Math.min(text, background) + 0.05),
    };
  }, pseudo);

async function chooseTheme(page: Page, name: string): Promise<void> {
  await page.getByTestId("nav-settings").click();
  await page.getByRole("radio", { name, exact: true }).check();
}

test.describe("shell", () => {
  test("rail navigation moves aria-current", async ({ page }) => {
    await openApp(page);
    const ids = ["tab-songs", "tab-setlists", "nav-settings", "nav-help"];
    for (const id of [...ids.slice(1), "tab-songs"]) {
      await page.getByTestId(id).click();
      await expect(page.getByTestId(id)).toHaveAttribute(
        "aria-current",
        "page",
      );
      await expect(
        page.getByTestId("nav-rail").locator('[aria-current="page"]'),
      ).toHaveCount(1);
    }
  });

  for (const key of ["/", "Control+k"]) {
    test(`${key} focuses search from the settings view`, async ({ page }) => {
      await openApp(page);
      await page.getByTestId("nav-settings").click();
      await expect(page.getByTestId("settings-view")).toBeVisible();
      await page.keyboard.press(key);
      await expect(page.getByTestId("search-input")).toBeFocused();
    });
  }

  test("? opens the shortcut sheet and Escape closes it", async ({ page }) => {
    await openApp(page);
    await page.keyboard.press("?");
    await expect(page.getByTestId("shortcut-sheet")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("shortcut-sheet")).toHaveCount(0);
  });

  test("F1 opens help and search narrows the topics", async ({ page }) => {
    await openApp(page);
    await page.keyboard.press("F1");
    await expect(page.getByTestId("help-view")).toBeVisible();
    const topics = page.getByTestId("help-topic");
    const all = await topics.count();
    expect(all).toBeGreaterThan(1);
    await page.getByTestId("help-search").fill("Ollama");
    await expect.poll(() => topics.count()).toBeLessThan(all);
    await expect(topics.first()).toBeVisible();
    await page.getByTestId("help-search").fill("zzzz-nothing");
    await expect(topics).toHaveCount(0);
  });

  test("below 900px: one column with a back control", async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 600 });
    await openApp(page);
    const pane = page.getByTestId("song-pane");
    const list = page.getByTestId("song-list");
    await expect(list).toBeVisible();
    await expect(pane).toBeHidden();
    await openSong(page, KEYED.title);
    await expect(pane).toBeVisible();
    await expect(list).toBeHidden();
    await page.getByRole("button", { name: STRINGS.navBack }).click();
    await expect(list).toBeVisible();
    await expect(pane).toBeHidden();
  });

  test("Help collapses below 720px without horizontal scrolling", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 700, height: 600 });
    await openApp(page);
    await page.getByTestId("nav-help").click();
    const article = page.getByTestId("help-article");
    await expect(article).toBeVisible();
    const topic = await box(page.getByTestId("help-topic").last());
    const body = await box(article);
    // Collapsed: the article sits below the topic list, not beside it.
    expect(body.y).toBeGreaterThanOrEqual(topic.y + topic.height);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  });
});

test.describe("first-run tour", () => {
  test("shows without the flag, and skip persists", async ({ page }) => {
    await openApp(page, { tour: true });
    await expect(page.getByTestId("tour")).toBeVisible();
    await page.getByTestId("tour-skip").click();
    await expect(page.getByTestId("tour")).toHaveCount(0);
    await page.reload();
    await page.waitForSelector('[data-testid="song-list"] button');
    await expect(page.getByTestId("search-input")).toBeVisible();
    await expect(page.getByTestId("tour")).toHaveCount(0);
  });

  for (const lang of ["en", "he"] as const) {
    for (const size of [
      { width: 1280, height: 720 },
      { width: 800, height: 500 },
    ]) {
      test(`every step stays on screen (${lang} ${size.width}px)`, async ({
        page,
      }) => {
        await page.setViewportSize(size);
        await openApp(page, { tour: true });
        if (lang === "he") await page.getByTestId("locale-he").click();
        const tour = page.getByTestId("tour");
        for (let step = 0; step < 5; step++) {
          await expect(tour).toBeVisible();
          await expectInViewport(page, tour);
          if (step === 0) {
            // Beside the rail's side of the window: mirrored in Hebrew.
            const b = await box(tour);
            const middle = b.x + b.width / 2;
            if (lang === "he") expect(middle).toBeGreaterThan(size.width / 2);
            else expect(middle).toBeLessThan(size.width / 2);
          }
          await page.getByTestId("tour-next").click();
        }
        await expect(tour).toHaveCount(0);
      });
    }
  }
});

test.describe("theme and display", () => {
  test("theme changes the background, persists, and keeps contrast", async ({
    page,
  }) => {
    await openApp(page);
    await chooseTheme(page, STRINGS.settingsThemeLight);
    await page.getByTestId("tab-songs").click();
    await openSong(page, KEYED.title);
    const light = await contrast(page);
    await chooseTheme(page, STRINGS.settingsThemeDark);
    await page.getByTestId("tab-songs").click();
    await openSong(page, KEYED.title);
    const dark = await contrast(page);
    expect(light.background).toBeGreaterThan(0.7);
    expect(dark.background).toBeLessThan(0.2);
    expect(light.ratio).toBeGreaterThanOrEqual(4.5);
    expect(dark.ratio).toBeGreaterThanOrEqual(4.5);

    await page.reload();
    await page.waitForSelector('[data-testid="song-list"] button');
    await expect(html(page)).toHaveAttribute("data-theme", "dark");
    await openSong(page, KEYED.title);
    expect((await contrast(page)).background).toBeLessThan(0.2);
  });

  for (const theme of ["light", "dark"] as const) {
    test(`Help search and topics keep 4.5:1 contrast (${theme})`, async ({
      page,
    }) => {
      await openApp(page);
      await chooseTheme(
        page,
        theme === "dark"
          ? STRINGS.settingsThemeDark
          : STRINGS.settingsThemeLight,
      );
      await page.getByTestId("nav-help").click();
      const search = page.getByTestId("help-search");
      const placeholder = await textContrast(search, "::placeholder");
      // --text-muted, so the placeholder rule (not the input colour) was read.
      expect(placeholder.color).toBe(
        theme === "dark" ? "rgb(169, 169, 180)" : "rgb(86, 86, 95)",
      );
      expect(placeholder.ratio).toBeGreaterThanOrEqual(4.5);
      await search.fill("a");
      expect((await textContrast(search)).ratio).toBeGreaterThanOrEqual(4.5);
      const topics = page.getByTestId("help-topic");
      expect(await topics.count()).toBeGreaterThan(1);
      for (const topic of await topics.all()) {
        expect((await textContrast(topic)).ratio).toBeGreaterThanOrEqual(4.5);
      }
      // Hovered, and not the current topic.
      await topics.last().hover();
      expect((await textContrast(topics.last())).ratio).toBeGreaterThanOrEqual(
        4.5,
      );
    });
  }

  test("font size scales the root font size", async ({ page }) => {
    await openApp(page);
    const rootSize = () =>
      html(page).evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    const before = await rootSize();
    await page.getByTestId("nav-settings").click();
    await page
      .getByRole("radio", { name: STRINGS.settingsFontLarge, exact: true })
      .check();
    await expect.poll(rootSize).toBeCloseTo(before * 1.15, 1);
  });

  test("dark theme prints black on white", async ({ page }) => {
    await openApp(page);
    await chooseTheme(page, STRINGS.settingsThemeDark);
    await page.getByTestId("tab-songs").click();
    await openSong(page, KEYED.title);
    await page.emulateMedia({ media: "print" });
    const printed = await contrast(page);
    expect(printed.background).toBeCloseTo(1, 2);
    // 21 is black on white.
    expect(printed.ratio).toBeGreaterThan(18);
  });
});

test.describe("text contrast of the shell", () => {
  const expectReadable = async (target: Locator, what: string) =>
    expect((await textContrast(target)).ratio, what).toBeGreaterThanOrEqual(
      4.5,
    );

  for (const scheme of ["light", "dark", "system-dark"] as const) {
    test(`locale toggle and key labels are at least 4.5:1 (${scheme})`, async ({
      page,
    }) => {
      await page.emulateMedia({
        colorScheme: scheme === "system-dark" ? "dark" : "light",
      });
      await openApp(page);
      await chooseTheme(
        page,
        {
          light: STRINGS.settingsThemeLight,
          dark: STRINGS.settingsThemeDark,
          "system-dark": STRINGS.settingsThemeSystem,
        }[scheme],
      );
      await page.getByTestId("tab-songs").click();

      for (const [id, pressed] of [
        ["locale-en", "true"],
        ["locale-he", "false"],
      ] as const) {
        const button = page.getByTestId(id);
        await expect(button).toHaveAttribute("aria-pressed", pressed);
        await expectReadable(button, `${id} pressed=${pressed}`);
      }

      const row = (title: string) =>
        page
          .getByTestId("song-list")
          .getByTestId("song-item")
          .filter({ hasText: title });
      const keyOf = (title: string) => row(title).getByTestId("song-row-key");
      await expectReadable(keyOf(KEYED.title), "key label, plain row");
      await row(KEYED.title).hover();
      await expectReadable(keyOf(KEYED.title), "key label, hovered row");
      await openSong(page, KEYED.title);
      await expect(row(KEYED.title)).toHaveAttribute("aria-current", "true");
      await page.mouse.move(0, 0);
      await expectReadable(keyOf(KEYED.title), "key label, current row");

      const headerLabel = page
        .getByTestId("song-header")
        .getByText(STRINGS.key, { exact: true });
      await expectReadable(headerLabel, "song header key label");
    });

    test(`view labels and filter chips are at least 4.5:1 (${scheme})`, async ({
      page,
    }) => {
      await page.emulateMedia({
        colorScheme: scheme === "system-dark" ? "dark" : "light",
      });
      await openApp(page);
      await chooseTheme(
        page,
        {
          light: STRINGS.settingsThemeLight,
          dark: STRINGS.settingsThemeDark,
          "system-dark": STRINGS.settingsThemeSystem,
        }[scheme],
      );
      await page.getByTestId("tab-songs").click();
      await openSong(page, KEYED.title);
      // The Shapes label is rendered only with a capo.
      await page.getByTestId("capo-select").selectOption("2");
      await expect(page.getByTestId("shape-key")).toBeVisible();

      for (const name of [STRINGS.transpose, STRINGS.capo, STRINGS.shapes]) {
        const label = page
          .getByTestId("transpose-value")
          .locator("xpath=../..")
          .getByText(name, { exact: true });
        await expectReadable(label, `view control label ${name}`);
      }

      for (const [id, checked] of [
        ["library-filter-all", "true"],
        ["library-filter-he", "false"],
        ["library-filter-en", "false"],
        ["library-filter-mixed", "false"],
      ] as const) {
        const chip = page.getByTestId(id);
        await expect(chip).toHaveAttribute("aria-checked", checked);
        await expectReadable(chip, `${id} checked=${checked}`);
      }
    });
  }
});

test.describe("Ollama", () => {
  async function testConnection(page: Page, script: OllamaScript) {
    await openApp(page, { ollama: script });
    await page.getByTestId("nav-settings").click();
    const ai = page.getByTestId("settings-ai");
    await ai
      .getByRole("button", { name: STRINGS.settingsTestConnection })
      .click();
    return ai.getByRole("status");
  }

  test("test connection succeeds", async ({ page }) => {
    const status = await testConnection(page, {});
    await expect(status).toContainText("0.9.9-test");
  });

  test("test connection reports a server that is not running", async ({
    page,
  }) => {
    const status = await testConnection(page, { check: "unreachable" });
    await expect(status).toContainText(STRINGS.settingsNotRunning);
  });

  async function openImport(page: Page, script: OllamaScript, lang = "en") {
    await page.addInitScript(() => {
      localStorage.setItem(
        "shir.ai",
        JSON.stringify({
          baseUrl: "http://localhost:11434",
          model: "llama-test",
          timeoutSecs: 120,
        }),
      );
      (window as unknown as Record<string, unknown>).__SHIR_DOCUMENT__ =
        "A morning song\nG D\nWake up with the light";
    });
    await openApp(page, { ollama: script });
    if (lang === "he") await page.getByTestId("locale-he").click();
    await page.getByTestId("ai-import").click();
    await page.getByTestId("ai-source-document").check();
    await page.getByTestId("ai-pick-document").click();
    await expect(page.getByTestId("ai-picked")).toBeVisible();
    await page
      .getByRole("button", {
        name: lang === "he" ? HE.localModelRun : STRINGS.localModelRun,
      })
      .click();
  }

  for (const [lang, words] of [
    ["en", STRINGS],
    ["he", HE],
  ] as const) {
    test(`running dialog: one Cancel, one Stop, 24px targets (${lang})`, async ({
      page,
    }) => {
      await openImport(page, { delayMs: 30_000 }, lang);
      const dialog = page.getByTestId("ai-import-dialog");
      const button = (name: string) =>
        dialog.getByRole("button", { name, exact: true });
      await expect(button(words.cancel)).toHaveCount(1);
      await expect(button(words.localModelCancel)).toHaveCount(1);
      await expectTargets(dialog.getByRole("button"));
      await expectTargets(page.getByTestId("locale-toggle").locator("button"));

      // Finished run: Run, Copy prompt, Read songs and Review are all shown.
      await button(words.localModelCancel).click();
      await expect(button(words.localModelRun)).toBeVisible();
      await page
        .getByTestId("ai-reply")
        .fill("```chordpro\n{title: Morning Light}\n[G]Wake up\n```");
      await page.getByTestId("ai-parse").click();
      await expect(page.getByTestId("ai-review")).toBeVisible();
      await expectTargets(dialog.getByRole("button"));
    });
  }

  test("the set-up button is a 24px target", async ({ page }) => {
    await openApp(page);
    await page.getByTestId("ai-import").click();
    const dialog = page.getByTestId("ai-import-dialog");
    await expect(
      dialog.getByRole("button", { name: STRINGS.localModelSetup }),
    ).toBeVisible();
    await expectTargets(dialog.getByRole("button"));
  });

  test("local run puts the reply into the review list", async ({ page }) => {
    const reply =
      "```chordpro\n{title: Morning Light}\n[G]Wake up with the [D]light\n```";
    await openImport(page, { reply });
    await expect(page.getByTestId("ai-reply")).toHaveValue(reply);
    await expect(page.getByTestId("ai-song")).toHaveCount(1);
    await expect(page.getByTestId("ai-songs")).toContainText("Morning Light");
  });

  test("a running generation can be cancelled", async ({ page }) => {
    await openImport(page, { delayMs: 30_000 });
    await page
      .getByTestId("ai-import-dialog")
      .locator('[aria-busy="true"]')
      .getByRole("button", { name: STRINGS.localModelCancel })
      .click();
    await expect(page.getByText(STRINGS.localModelCancelled)).toBeVisible();
    await expect(
      page.getByRole("button", { name: STRINGS.localModelRun }),
    ).toBeVisible();
    await expect(page.getByTestId("ai-reply")).toHaveValue("");
    const cancelled = await page.evaluate(
      () =>
        (window as unknown as { __ollamaCancelled?: unknown[] })
          .__ollamaCancelled?.length,
    );
    expect(cancelled).toBe(1);
  });
});

test.describe("Hebrew layout", () => {
  test("rail on the right and help article right-to-left", async ({ page }) => {
    await openApp(page);
    const width = page.viewportSize()!.width;
    const rail = page.getByTestId("nav-rail");
    expect((await box(rail)).x).toBeLessThan(width / 2);
    await page.getByTestId("locale-he").click();
    await expect(html(page)).toHaveAttribute("dir", "rtl");
    const mirrored = await box(rail);
    expect(mirrored.x + mirrored.width).toBeCloseTo(width, 0);
    await page.getByTestId("nav-help").click();
    await expect(page.getByTestId("help-article")).toHaveCSS(
      "direction",
      "rtl",
    );
  });
});

/** Marks every visible, enabled element under `root` that paints its own text. */
const markText = (root: Locator) =>
  root.evaluate((scope) => {
    for (const el of document.querySelectorAll("[data-sweep]")) {
      el.removeAttribute("data-sweep");
    }
    const shown = (el: Element) => {
      const r = el.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1) return false;
      if (getComputedStyle(el).visibility !== "visible") return false;
      for (let e: Element | null = el; e !== null; e = e.parentElement) {
        if (getComputedStyle(e).opacity === "0") return false;
      }
      return true;
    };
    const found: { placeholder: boolean; what: string }[] = [];
    for (const el of [scope, ...scope.querySelectorAll("*")]) {
      if (!(el instanceof HTMLElement) || el.tagName === "OPTION") continue;
      if (el.closest(":disabled, [aria-disabled='true']")) continue;
      const field =
        el instanceof HTMLTextAreaElement ||
        el instanceof HTMLSelectElement ||
        (el instanceof HTMLInputElement &&
          !["checkbox", "radio", "range", "file", "hidden"].includes(el.type));
      const ownText = [...el.childNodes].some(
        (n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim() !== "",
      );
      if (!(field || ownText) || !shown(el)) continue;
      const placeholder =
        (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) &&
        el.value === "" &&
        el.placeholder !== "";
      el.dataset.sweep = String(found.length);
      found.push({
        placeholder,
        what: `${el.tagName.toLowerCase()}.${el.className} ${
          el.dataset.testid ?? ""
        } "${(el.textContent ?? "").trim().slice(0, 30)}"`,
      });
    }
    return found;
  });

/**
 * WebKit computes the UA default `background-color` for a natively painted
 * control even when it paints a dark one, so `textContrast` cannot see that
 * background. For those controls only, returns the ratio against the most
 * frequent painted pixel; null for every other element.
 */
async function paintedContrast(target: Locator): Promise<number | null> {
  const native = await target.evaluate((el) => {
    if (!(el instanceof HTMLButtonElement || el instanceof HTMLSelectElement)) {
      return false;
    }
    const probe = document.createElement(el.tagName);
    document.body.append(probe);
    const ua = getComputedStyle(probe).backgroundColor;
    probe.remove();
    const style = getComputedStyle(el);
    return style.appearance !== "none" && style.backgroundColor === ua;
  });
  if (!native) return null;
  const png = (await target.screenshot()).toString("base64");
  return target.evaluate(async (el, data) => {
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const image = await createImageBitmap(
      new Blob([bytes], { type: "image/png" }),
    );
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, image.width, image.height).data;
    const counts = new Map<string, number>();
    for (let i = 0; i < pixels.length; i += 4) {
      const key = `rgb(${pixels[i]}, ${pixels[i + 1]}, ${pixels[i + 2]})`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const background = [...counts].sort((a, b) => b[1] - a[1])[0]![0];
    const lum = (color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data]
        .slice(0, 3)
        .map((v) => {
          const s = v / 255;
          return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const a = lum(getComputedStyle(el).color);
    const b = lum(background);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }, png);
}

async function expectAllReadable(root: Locator, view: string): Promise<void> {
  const found = await markText(root);
  expect(found.length, view).toBeGreaterThan(0);
  const failures: string[] = [];
  for (const [i, { placeholder, what }] of found.entries()) {
    const target = root.page().locator(`[data-sweep="${i}"]`);
    const computed = await textContrast(
      target,
      placeholder ? "::placeholder" : undefined,
    );
    const { color } = computed;
    let { ratio } = computed;
    if (ratio < 4.5) ratio = (await paintedContrast(target)) ?? ratio;
    if (ratio < 4.5) failures.push(`${what} ${color} ${ratio.toFixed(2)}`);
  }
  expect.soft(failures, view).toEqual([]);
}

test.describe("contrast sweep of every text element", () => {
  for (const scheme of ["light", "dark", "system-dark"] as const) {
    test(`views and dialogs are at least 4.5:1 (${scheme})`, async ({
      page,
    }) => {
      test.slow();
      await page.emulateMedia({
        colorScheme: scheme === "system-dark" ? "dark" : "light",
      });
      await openApp(page);
      await chooseTheme(
        page,
        {
          light: STRINGS.settingsThemeLight,
          dark: STRINGS.settingsThemeDark,
          "system-dark": STRINGS.settingsThemeSystem,
        }[scheme],
      );
      await page.getByTestId("tab-songs").click();
      const body = page.locator("body");

      await openSong(page, KEYED.title);
      await page.mouse.move(0, 0);
      await expectAllReadable(body, "songs view");

      await page.getByTestId("select-songs").click();
      // One English and one Hebrew song, so both kinds of link are measured.
      for (const title of [KEYED.title, HEBREW.title]) {
        await page
          .getByTestId("song-item")
          .filter({ hasText: title })
          .first()
          .click();
      }
      await page.getByTestId("add-selected-to-setlist").click();
      await page.getByTestId("add-to-setlist-name").fill("Evening set");
      await expectAllReadable(
        page.getByTestId("add-to-setlist"),
        "add-to-setlist dialog",
      );
      await page.getByTestId("add-to-setlist-confirm").click();
      await page.getByTestId("select-done").click();

      await page.getByTestId("tab-setlists").click();
      await page.getByTestId("setlist-select").first().click();
      await expect(page.getByTestId("setlist-entry")).toHaveCount(2);
      await page.mouse.move(0, 0);
      await expectAllReadable(body, "setlists view");
      const links = page.getByTestId("setlist-entry-title");
      for (const title of [KEYED.title, HEBREW.title]) {
        await expect(links.filter({ hasText: title })).toHaveCount(1);
      }
      for (const link of await links.all()) {
        expect(
          (await textContrast(link)).ratio,
          "song link",
        ).toBeGreaterThanOrEqual(4.5);
        await link.hover();
        expect(
          (await textContrast(link)).ratio,
          "hovered song link",
        ).toBeGreaterThanOrEqual(4.5);
      }

      await page.getByTestId("tab-songs").click();
      await openSong(page, KEYED.title);
      await page.getByTestId("edit-song").click();
      await expect(page.getByTestId("editor-visual")).toBeVisible();
      await page
        .locator('[data-testid="visual-line"][data-kind="lyric"]')
        .first()
        .locator('[data-pos="1"]')
        .click();
      await expect(page.getByTestId("chord-picker")).toBeVisible();
      await expectAllReadable(body, "editor, visual tab with chord picker");
      await page.getByTestId("chord-close").click();
      await page.getByTestId("editor-tab-source").click();
      await expect(page.getByTestId("editor-input")).toBeVisible();
      await expectAllReadable(body, "editor, source tab");
      await page.getByTestId("editor-cancel").click();

      await page.getByTestId("ai-import").click();
      await expectAllReadable(
        page.getByTestId("ai-import-dialog"),
        "AI import dialog",
      );
      await page.keyboard.press("Escape");
      await expect(page.getByTestId("ai-import-dialog")).toHaveCount(0);

      await page.getByTestId("about-open").click();
      await expect(page.getByTestId("about-dialog")).toBeVisible();
      await expectAllReadable(page.getByTestId("about-dialog"), "About dialog");
    });
  }
});
