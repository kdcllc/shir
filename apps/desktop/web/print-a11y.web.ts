import { expect, test } from "@playwright/test";
import { STRINGS } from "../src/strings";
import { DENSE, KEYED, KEYLESS, openApp, openSong } from "./stub";

/** Every `[data-ui-chrome]` element's computed display (must all be none in print). */
const chromeDisplays = (page: import("@playwright/test").Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("[data-ui-chrome]")].map((el) => ({
      id:
        el.getAttribute("data-testid") ??
        el.getAttribute("aria-label") ??
        el.tagName,
      display: getComputedStyle(el).display,
    })),
  );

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

interface AxNode {
  nodeId: string;
  backendDOMNodeId?: number;
  ignored?: boolean;
  role?: { value?: string };
  name?: { value?: string };
  childIds?: string[];
}

/** The full AX tree plus the backend node id of the first match for `selector`. */
async function axTreeAndBackendId(
  cdp: import("@playwright/test").CDPSession,
  selector: string,
): Promise<{ nodes: AxNode[]; backendNodeId: number }> {
  const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
  const { nodeId } = await cdp.send("DOM.querySelector", {
    nodeId: root.nodeId,
    selector,
  });
  expect(nodeId, `no DOM node for ${selector}`).toBeGreaterThan(0);
  const { node } = await cdp.send("DOM.describeNode", { nodeId });
  const tree = await cdp.send("Accessibility.getFullAXTree");
  return { nodes: tree.nodes as AxNode[], backendNodeId: node.backendNodeId };
}

/** The AX node whose backendDOMNodeId is the element matching `selector`. */
async function axNodeFor(
  cdp: import("@playwright/test").CDPSession,
  selector: string,
): Promise<AxNode | undefined> {
  const { nodes, backendNodeId } = await axTreeAndBackendId(cdp, selector);
  return nodes.find((n) => n.backendDOMNodeId === backendNodeId);
}

/** Names of the AX descendants of the element matching `selector`, joined. */
async function axSubtreeText(
  cdp: import("@playwright/test").CDPSession,
  selector: string,
): Promise<string | undefined> {
  const { nodes, backendNodeId } = await axTreeAndBackendId(cdp, selector);
  const byId = new Map(nodes.map((n) => [n.nodeId, n]));
  const start = nodes.find((n) => n.backendDOMNodeId === backendNodeId);
  if (start === undefined) return undefined;
  const parts: string[] = [];
  const visit = (n: AxNode): void => {
    for (const id of n.childIds ?? []) {
      const child = byId.get(id);
      if (child === undefined) continue;
      if (child.name?.value) parts.push(String(child.name.value));
      visit(child);
    }
  };
  visit(start);
  return parts.join(" ");
}

/** Chord boxes, and the farthest a box's start edge is from its syllable's. */
const chordGeometry = (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const deltas = [
      ...document.querySelectorAll("[data-song] [data-anchor]"),
    ].map((anchor) => {
      const box = anchor.querySelector("[data-chord-box]") as HTMLElement;
      const syllable = document.createRange();
      syllable.selectNode(anchor.firstChild as Node);
      const s = syllable.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      // `dir` on the box is its syllable's direction: the logical start edge.
      return Math.abs(box.dir === "rtl" ? b.right - s.right : b.left - s.left);
    });
    return { anchors: deltas.length, maxDelta: Math.max(...deltas) };
  });

test.describe("print media (built frontend)", () => {
  test("F28: viewer chrome is hidden, song content stays", async ({ page }) => {
    await openApp(page);
    await openSong(page, KEYED.title);
    // Each region's named control is on screen first, so "hidden in print" cannot
    // pass on a control that was never rendered.
    const controls = [
      "transpose-up",
      "reset-view",
      "library-sort",
      "library-filter-all",
      "search-input",
      "new-song",
      "nav-rail",
    ];
    for (const id of controls) {
      await expect(page.getByTestId(id), id).toBeVisible();
    }
    await page.emulateMedia({ media: "print" });
    for (const id of controls) {
      await expect(page.getByTestId(id), id).toBeHidden();
    }

    const chrome = await chromeDisplays(page);
    // Sidebar, toolbars, header actions and the locale toggle are all marked.
    expect(chrome.length).toBeGreaterThan(5);
    expect(chrome.filter((c) => c.display !== "none")).toEqual([]);
    for (const id of [
      "nav-rail",
      "locale-toggle",
      "song-list",
      "edit-song",
      "delete-song",
    ]) {
      expect(chrome.map((c) => c.id)).toContain(id);
    }

    await expect(page.getByTestId("song-title")).toBeVisible();
    // The first letter of a lyric is its own anchor span (chord box), so match the tail.
    const lyrics = page.locator('[data-song] [data-line="lyric"]');
    await expect(lyrics).toHaveCount(2);
    await expect(lyrics.nth(0)).toBeVisible();
    await expect(lyrics.nth(0)).toContainText("irst lyric line");
    await expect(lyrics.nth(1)).toBeVisible();
    await expect(lyrics.nth(1)).toContainText("econd lyric line");
  });

  test("F30: No key is hidden, a real key prints", async ({ page }) => {
    await openApp(page);
    await openSong(page, KEYLESS.title);
    await expect(page.getByTestId("sounding-key")).toBeVisible();
    await expect(page.getByText(STRINGS.noKey)).toBeVisible();
    await page.emulateMedia({ media: "print" });
    await expect(page.getByTestId("sounding-key")).toBeHidden();
    await expect(page.getByText(STRINGS.noKey)).toBeHidden();

    await page.emulateMedia({ media: "screen" });
    await openSong(page, KEYED.title);
    await page.emulateMedia({ media: "print" });
    await expect(page.getByTestId("sounding-key")).toBeVisible();
    await expect(page.getByTestId("sounding-key")).toHaveText(KEYED.key);
  });

  for (const view of ["settings", "help"] as const) {
    test(`the ${view} view does not print`, async ({ page }) => {
      await openApp(page);
      await openSong(page, KEYED.title);
      await page.getByTestId(`nav-${view}`).click();
      await expect(page.getByTestId(`${view}-view`)).toBeVisible();
      const pane = page.getByTestId("song-pane");
      await expect(pane).toBeHidden();
      // Out of flow and invisible, all of its content included.
      await expect(pane).toHaveCSS("visibility", "hidden");
      await expect(pane).toHaveCSS("position", "fixed");
      expect(
        await pane.evaluate(
          (el) =>
            [...el.querySelectorAll("*")].filter(
              (c) => getComputedStyle(c).visibility !== "hidden",
            ).length,
        ),
      ).toBe(0);
      await page.emulateMedia({ media: "print" });
      await expect(page.getByTestId(`${view}-view`)).toBeHidden();
      await expect(page.getByTestId("song-title")).toBeVisible();
      await expect(page.getByTestId("song-title")).toHaveText(KEYED.title);
      const lyrics = page.locator('[data-song] [data-line="lyric"]');
      await expect(lyrics).toHaveCount(2);
      await expect(lyrics.nth(0)).toBeVisible();
      await expect(lyrics.nth(1)).toBeVisible();
      const chords = page.locator("[data-song] [data-chord-box]");
      await expect(chords.first()).toBeVisible();
    });
  }

  for (const view of ["songs", "settings"] as const) {
    // The ResizeObserver stays live: print media alone re-pads the chords at the
    // printable width.
    test(`a dense song keeps its chord layout in print from ${view}`, async ({
      page,
    }) => {
      await openApp(page);
      await openSong(page, DENSE.title);
      await settle(page);
      if (view === "settings") {
        await page.getByTestId("nav-settings").click();
        await expect(page.getByTestId("settings-view")).toBeVisible();
        await settle(page);
      }
      const printable = await page.evaluate(() => {
        const probe = document.createElement("div");
        probe.style.inlineSize = "180mm";
        document.body.append(probe);
        const px = Number.parseFloat(getComputedStyle(probe).inlineSize);
        probe.remove();
        return px;
      });

      await page.emulateMedia({ media: "print" });
      // The print matchMedia listener runs at the next frame.
      await page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => r(null))),
      );
      for (const wait of [0, 3000]) {
        await page.waitForTimeout(wait);
        const { anchors, maxDelta } = await chordGeometry(page);
        expect(anchors).toBeGreaterThan(5);
        expect(maxDelta, `maxDelta after ${wait} ms`).toBeLessThan(2);
        expect(await chordOverlaps(page), `overlaps after ${wait} ms`).toBe(0);
        const width = await page
          .locator("[data-song]")
          .evaluate((el) => el.getBoundingClientRect().width);
        expect(
          Math.abs(width - printable),
          `song width after ${wait} ms`,
        ).toBeLessThan(1);
      }
    });
  }

  for (const viewport of [null, 800]) {
    for (const view of ["settings", "help"] as const) {
      // A real print does not wait for ResizeObserver: the padding the overlap
      // pass wrote for the screen must still be there under Settings and Help.
      test(`a dense song prints without chord overlaps from ${view}${viewport ? ` at ${viewport}px` : ""}`, async ({
        page,
      }) => {
        if (viewport)
          await page.setViewportSize({ width: viewport, height: 900 });
        await page.addInitScript(freezableResizeObserver);
        await openApp(page);
        await openSong(page, DENSE.title);
        await settle(page);
        expect(await chordOverlaps(page)).toBe(0);
        const pane = page.getByTestId("song-pane");
        const width = () => pane.evaluate((el) => el.clientWidth);
        const songsWidth = await width();

        await page.getByTestId(`nav-${view}`).click();
        await expect(page.getByTestId(`${view}-view`)).toBeVisible();
        await settle(page);
        expect(await width()).toBe(songsWidth);
        await page.evaluate(() =>
          Object.assign(window, { __freezeResize: true }),
        );
        await page.emulateMedia({ media: "print" });
        await expect(page.getByTestId("song-title")).toBeVisible();
        expect(await chordOverlaps(page)).toBe(0);
      });
    }
  }

  // A narrow window: the pane is narrower than the paper, so only the print
  // handlers (not the frozen ResizeObserver) can re-pad at the printed width.
  for (const view of ["songs", "settings"] as const) {
    test(`a dense song is re-padded for paper from ${view} at 800px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 800, height: 900 });
      await page.addInitScript(freezableResizeObserver);
      await openApp(page);
      await openSong(page, DENSE.title);
      await settle(page);
      if (view === "settings") {
        await page.getByTestId("nav-settings").click();
        await expect(page.getByTestId("settings-view")).toBeVisible();
        await settle(page);
      }
      await page.evaluate(() => {
        Object.assign(window, { __freezeResize: true });
        window.dispatchEvent(new Event("beforeprint"));
      });
      await page.emulateMedia({ media: "print" });
      await settle(page);
      const { anchors, maxDelta } = await chordGeometry(page);
      expect(anchors).toBeGreaterThan(5);
      expect(maxDelta).toBeLessThan(2);
      expect(await chordOverlaps(page)).toBe(0);
      // Measured at the printable width: 180mm at 96 px per inch.
      const width = await page
        .locator("[data-song]")
        .evaluate((el) => el.getBoundingClientRect().width);
      expect(Math.abs(width - (180 / 25.4) * 96)).toBeLessThan(1);
    });
  }

  test("F36: the open editor prints no controls", async ({ page }) => {
    await openApp(page);
    await openSong(page, KEYED.title);
    await page.getByTestId("edit-song").click();
    await page.waitForSelector('[data-testid="editor-visual"]');

    // Open the chord picker too, so it is part of what must not print.
    await page
      .locator('[data-testid="visual-line"][data-kind="lyric"]')
      .first()
      .locator('[data-pos="1"]')
      .click();
    await expect(page.getByTestId("chord-picker")).toBeVisible();
    await page.emulateMedia({ media: "print" });

    const chrome = await chromeDisplays(page);
    expect(chrome.length).toBeGreaterThan(5);
    expect(chrome.filter((c) => c.display !== "none")).toEqual([]);
    // Meta form, section controls and the picker each sit inside marked chrome.
    for (const id of [
      "meta-form",
      "add-section",
      "chord-picker",
      "chord-input",
    ]) {
      const marked = await page
        .getByTestId(id)
        .first()
        .evaluate((el) => el.closest("[data-ui-chrome]") !== null);
      expect(marked, id).toBe(true);
      await expect(page.getByTestId(id).first(), id).toBeHidden();
    }
  });
});

test.describe("accessibility (built frontend)", () => {
  test("F51: the empty chord warning stays in the rendering tree", async ({
    page,
  }) => {
    await openApp(page);
    await openSong(page, KEYED.title);
    await page.getByTestId("edit-song").click();
    await page.waitForSelector('[data-testid="editor-visual"]');
    await page
      .locator('[data-testid="visual-line"][data-kind="lyric"]')
      .first()
      .locator('[data-pos="1"]')
      .click();
    const status = page.getByTestId("chord-picker").getByRole("status");
    await expect(status).toHaveCount(1);
    await expect(status).toHaveText("");

    const style = await status.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { display: cs.display, visibility: cs.visibility };
    });
    expect(style.display).not.toBe("none");
    expect(style.visibility).not.toBe("hidden");

    await page.getByTestId("chord-input").fill("xyz");
    await expect(status).toHaveText(STRINGS.chordUnknown);
  });
  test("F51: the empty chord warning is a status node in Chromium's accessibility tree", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "CDP is Chromium-only");
    await openApp(page);
    await openSong(page, KEYED.title);
    await page.getByTestId("edit-song").click();
    await page.waitForSelector('[data-testid="editor-visual"]');
    await page
      .locator('[data-testid="visual-line"][data-kind="lyric"]')
      .first()
      .locator('[data-pos="1"]')
      .click();
    const status = page.getByTestId("chord-picker").getByRole("status");
    await expect(status).toHaveCount(1);
    await expect(status).toHaveText("");

    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Accessibility.enable");
    const selector = '[data-testid="chord-warning"]';
    const before = await axNodeFor(cdp, selector);
    expect(before, "no AX node for the empty chord warning").toBeDefined();
    expect(before?.role?.value).toBe("status");
    expect(before?.ignored).not.toBe(true);

    await page.getByTestId("chord-input").fill("xyz");
    await expect(status).toHaveText(STRINGS.chordUnknown);
    const after = await axNodeFor(cdp, selector);
    expect(after?.role?.value).toBe("status");
    const name = String(after?.name?.value ?? "");
    const descendants = (await axSubtreeText(cdp, selector)) ?? "";
    expect(name + descendants).toContain(STRINGS.chordUnknown);
  });

  test("sidebar panels are named regions in Chromium's accessibility tree", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "CDP is Chromium-only");
    await openApp(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Accessibility.enable");

    const songs = await axNodeFor(cdp, '[data-testid="sidebar-panel-songs"]');
    expect(songs, "no AX node for sidebar-panel-songs").toBeDefined();
    expect(songs?.role?.value).toBe("region");
    expect(songs?.ignored).not.toBe(true);

    await page.getByTestId("tab-setlists").click();
    const setlists = await axNodeFor(
      cdp,
      '[data-testid="sidebar-panel-setlists"]',
    );
    expect(setlists, "no AX node for sidebar-panel-setlists").toBeDefined();
    expect(setlists?.role?.value).toBe("region");
    expect(setlists?.ignored).not.toBe(true);
  });
});
