import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { parseSong } from "chord-core";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(cleanup);
import { App } from "./App";
import { Demo } from "./components/Demo";
import { DICTS } from "./i18n";
import { pickLanguage, redirectTarget } from "./redirect";
import { SCREENSHOTS, screenshotPath } from "./screenshots";

// svguitar measures with getBBox, which jsdom lacks.
const proto = SVGElement.prototype as unknown as { getBBox?: () => unknown };
proto.getBBox ??= () => ({ x: 0, y: 0, width: 10, height: 10 });

const SITE = resolve(import.meta.dirname, "../..");
const fail = () => Promise.reject(new Error("offline"));

describe("i18n", () => {
  it("has identical key sets and matching code spans", () => {
    const en = Object.keys(DICTS.en).sort();
    expect(Object.keys(DICTS.he).sort()).toEqual(en);
    for (const k of en as (keyof typeof DICTS.en)[]) {
      expect(DICTS.he[k].length, k).toBeGreaterThan(0);
      expect(DICTS.he[k].split("`").length, k).toBe(
        DICTS.en[k].split("`").length,
      );
    }
  });
});

describe("redirect and screenshots", () => {
  it("sends Hebrew browsers to /he/ and the rest to /en/", () => {
    expect(pickLanguage(["he-IL", "en"])).toBe("he");
    expect(pickLanguage(["he"])).toBe("he");
    expect(pickLanguage(["en-US", "he"])).toBe("en");
    expect(pickLanguage(["hebrew-x"])).toBe("en");
    expect(pickLanguage([])).toBe("en");
    expect(pickLanguage(undefined)).toBe("en");
    expect(redirectTarget(["he"])).toBe("./he/");
    expect(redirectTarget(["fr"])).toBe("./en/");
  });

  it("matches the screenshot manifest", () => {
    expect([...SCREENSHOTS]).toEqual([
      "library",
      "diagrams",
      "editor",
      "setlist",
      "about",
    ]);
    expect(screenshotPath("library", "he")).toBe("screenshots/library-he.png");
  });

  it("ships a root page with links, noscript and the redirect script", () => {
    const html = readFileSync(resolve(SITE, "index.html"), "utf8");
    expect(html).toContain('href="./en/"');
    expect(html).toContain('href="./he/"');
    expect(html).toContain("<noscript>");
    expect(html).toContain("location.replace");
  });

  it("pins the root redirect page to the neutral en/ltr fallback", () => {
    const html = readFileSync(resolve(SITE, "index.html"), "utf8");
    expect(html.match(/<html[^>]*>/g)).toEqual(['<html lang="en" dir="ltr">']);
  });
});

const sectionLabels = () =>
  [...document.querySelectorAll('[data-line="section"]')].map(
    (el) => el.textContent,
  );
const songTitle = (lang: "en" | "he") =>
  parseSong(
    readFileSync(resolve(SITE, `src/app/demo/demo.${lang}.cho`), "utf8"),
  ).song.title;

describe("demo", () => {
  it("transposes and shows capo shapes", () => {
    render(<Demo lang="en" />);
    expect(screen.getByTestId("key").textContent).toBe("G");
    fireEvent.click(screen.getByRole("button", { name: DICTS.en["demo.up"] }));
    fireEvent.click(screen.getByRole("button", { name: DICTS.en["demo.up"] }));
    expect(screen.getByTestId("offset").textContent).toBe("+2");
    expect(screen.getByTestId("key").textContent).toBe("A");
    expect(document.querySelector('[data-chord="A"]')).not.toBeNull();
    fireEvent.change(screen.getByLabelText(new RegExp(DICTS.en["demo.capo"])), {
      target: { value: "2" },
    });
    expect(screen.getByTestId("shape-key").textContent).toBe("G");
    expect(document.querySelector('[data-chord="G"]')).not.toBeNull();
    expect(screen.getByLabelText(DICTS.en["demo.diagrams"])).toBeTruthy();
  });

  it("keeps chords LTR inside the Hebrew demo", () => {
    render(<Demo lang="he" />);
    const chord = document.querySelector("[data-chord]");
    expect(
      chord?.closest("[dir=ltr]") ?? chord?.getAttribute("dir"),
    ).toBeTruthy();
    expect(sectionLabels()).toEqual(["בית", "פזמון"]);
    expect(songTitle("he")).toBe("דרך הפנס");
    expect(document.getElementById("demo-title")?.textContent).toBe(
      DICTS.he["demo.title"],
    );
    expect(document.body.textContent).not.toMatch(/verse|chorus/i);
  });

  it("labels the English sections and title", () => {
    render(<Demo lang="en" />);
    expect(sectionLabels()).toEqual(["Verse", "Chorus"]);
    expect(songTitle("en")).toBe("Lantern Road");
    expect(document.getElementById("demo-title")?.textContent).toBe(
      DICTS.en["demo.title"],
    );
  });

  it("removes the empty band above the first section label", () => {
    const css = readFileSync(resolve(SITE, "src/app/styles/site.css"), "utf8");
    expect(css).toMatch(
      /\.demo-sheet \[data-line="empty"\]:first-child \+ \[data-line="section"\] \{\s*margin-block-start: 0;\s*\}/,
    );
    expect(css).toMatch(
      /\.demo-sheet \[data-line="empty"\]:first-child \{\s*display: none;\s*\}/,
    );
  });
});

describe.each(["en", "he"] as const)("pages (%s)", (lang) => {
  const dir = lang === "he" ? "rtl" : "ltr";
  it("landing html carries lang, dir, meta and alternates", () => {
    const html = readFileSync(resolve(SITE, lang, "index.html"), "utf8");
    expect(html).toContain(`<html lang="${lang}" dir="${dir}">`);
    expect(html).toMatch(/rel="alternate"\s+hreflang="en"/);
    expect(html).toMatch(/rel="alternate"\s+hreflang="he"/);
    expect(html).toMatch(/property="og:title"/);
    const verify = readFileSync(
      resolve(SITE, lang, "verify/index.html"),
      "utf8",
    );
    expect(verify).toContain(`<html lang="${lang}" dir="${dir}">`);
  });

  it("landing renders its sections, with a download fallback on failure", async () => {
    render(<App lang={lang} page="landing" fetchImpl={fail} nav={{}} />);
    expect(
      screen.getByRole("link", { name: DICTS[lang]["a11y.skip"] }),
    ).toBeTruthy();
    expect(document.getElementById("hero-title")?.textContent).toBe(
      DICTS[lang]["hero.title"],
    );
    const current = document.querySelector('nav [aria-current="page"]');
    expect(current?.getAttribute("hreflang")).toBe(lang);
    expect(document.querySelectorAll("[data-feature]")).toHaveLength(8);
    const imgs = document.querySelectorAll("img.shot");
    expect(imgs.length).toBe(8);
    for (const img of imgs) {
      expect(img.getAttribute("loading")).toBe("lazy");
      expect(img.getAttribute("width")).toBeTruthy();
      expect(img.getAttribute("alt")).toBeTruthy();
    }
    fireEvent.error(imgs[0] as Element);
    expect(document.querySelectorAll("img.shot")).toHaveLength(7);
    await waitFor(() => {
      const links = screen.getAllByRole("link", {
        name: DICTS[lang]["downloads.fallbackLink"],
      });
      expect(links[0]?.getAttribute("href")).toBe(
        "https://github.com/kdcllc/shir/releases/latest",
      );
    });
  });

  it("landing shows the detected download with version and size", async () => {
    const f = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        tag_name: "v0.2.0",
        assets: [
          {
            name: "Shir_0.2.0_windows_x64-setup.exe",
            size: 3145728,
            browser_download_url: "https://github.com/kdcllc/shir/x.exe",
          },
        ],
      }),
    });
    render(
      <App
        lang={lang}
        page="landing"
        fetchImpl={f}
        nav={{ userAgent: "Windows NT 10.0; Win64; x64" }}
      />,
    );
    const dl = await screen.findAllByRole("link", { name: /Windows/ });
    expect(dl.length).toBeGreaterThan(0);
    expect(document.body.textContent).toContain("0.2.0");
    expect(document.body.textContent).toContain("3.0 MB");
    expect(
      within(document.body).getAllByText(/SmartScreen/).length,
    ).toBeGreaterThan(0);
  });

  it("verify page lists checksum commands in LTR blocks", () => {
    render(<App lang={lang} page="verify" />);
    const text = document.body.textContent ?? "";
    expect(text).toContain("sha256sum -c --ignore-missing SHA256SUMS.txt");
    expect(text).toContain("Get-FileHash");
    expect(text).toContain("shasum -a 256 -c");
    expect(text).toContain("gpg --verify SHA256SUMS.txt.asc SHA256SUMS.txt");
    expect(
      document.querySelectorAll("pre[dir=ltr]").length,
    ).toBeGreaterThanOrEqual(4);
    expect(
      document.querySelector('a[href$="docs/release-signing-key.asc"]'),
    ).not.toBeNull();
  });
});
