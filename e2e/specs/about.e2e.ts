import { browser, expect } from "@wdio/globals";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { HE } from "../../apps/desktop/src/i18n/he";
import { relaunch, tid, waitForShell } from "../src/harness";
import { LANGS } from "../src/launch";

const conf = JSON.parse(
  readFileSync(
    fileURLToPath(
      new URL("../../apps/desktop/src-tauri/tauri.conf.json", import.meta.url),
    ),
    "utf8",
  ),
) as { version: string };

async function activeTestId(): Promise<string | null> {
  return browser.execute(
    () => document.activeElement?.getAttribute("data-testid") ?? null,
  );
}

describe("about dialog", () => {
  before(async () => {
    await waitForShell();
  });

  it("shows no update banner shortly after launch", async () => {
    const appeared = await browser
      .waitUntil(async () => tid("update-banner").isExisting(), {
        timeout: 7_000,
        interval: 500,
      })
      .catch(() => false);
    expect(appeared).toBe(false);
  });

  it("opens with the app version from tauri.conf.json", async () => {
    await tid("about-open").click();
    await tid("about-dialog").waitForExist({ timeout: 10_000 });
    await expect(tid("about-version")).toHaveText(
      expect.stringContaining(conf.version),
    );
  });

  it("has the automatic check on by default and keeps it off after a restart", async () => {
    await expect(tid("about-auto-check")).toBeSelected();
    await tid("about-auto-check").click();
    await expect(tid("about-auto-check")).not.toBeSelected();
    await relaunch({ lang: LANGS.en });
    await tid("about-open").click();
    await tid("about-dialog").waitForExist({ timeout: 10_000 });
    await expect(tid("about-auto-check")).not.toBeSelected();
  });

  it("closes on Escape and returns focus to the opener", async () => {
    await browser.keys("Escape");
    await tid("about-dialog").waitForExist({ reverse: true, timeout: 10_000 });
    await browser.waitUntil(
      async () => (await activeTestId()) === "about-open",
      { timeout: 5_000, timeoutMsg: "focus did not return to about-open" },
    );
  });

  it("shows the Hebrew title in a Hebrew launch", async () => {
    await relaunch({ lang: LANGS.he });
    await tid("about-open").click();
    await tid("about-dialog").waitForExist({ timeout: 10_000 });
    await expect(tid("about-dialog").$("h2")).toHaveText(HE.aboutTitle);
  });
});
