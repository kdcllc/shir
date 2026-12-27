import { $, $$, browser, expect } from "@wdio/globals";
import { EN } from "../../apps/desktop/src/i18n/en";
import { relaunch, tid, waitForShell } from "../src/harness";

/** A port nothing listens on: the connection is refused on this machine. */
const CLOSED_URL = "http://127.0.0.1:1";

const urlInput = () => $('input[type="url"]');
const darkRadio = () =>
  $(`//label[normalize-space(.)="${EN.settingsThemeDark}"]/input`);

/** Sets the Ollama address, presses Test connection and waits for `message`. */
async function testConnection(url: string, message: string): Promise<void> {
  await urlInput().setValue(url);
  await $(`button=${EN.settingsTestConnection}`).click();
  await expect($('[data-testid="settings-ai"] [role="status"]')).toHaveText(
    expect.stringContaining(message),
    { wait: 15_000 },
  );
}

const theme = () =>
  browser.execute(() => document.documentElement.getAttribute("data-theme"));

describe("navigation rail, Help and Settings", () => {
  before(async () => {
    await waitForShell();
  });

  it("marks the current view on the rail", async () => {
    for (const id of [
      "tab-setlists",
      "nav-settings",
      "nav-help",
      "tab-songs",
    ]) {
      await tid(id).click();
      await expect(tid(id)).toHaveAttribute("aria-current", "page");
    }
  });

  it("opens the Help view with topics and an article", async () => {
    await tid("nav-help").click();
    await tid("help-view").waitForDisplayed();
    const topics = await $$('[data-testid="help-topic"]').getElements();
    expect(topics.length).toBeGreaterThan(1);
    await expect(tid("help-article")).toBeDisplayed();
  });

  it("rejects a public Ollama address and reports a closed port", async () => {
    await tid("nav-settings").click();
    await tid("settings-view").waitForDisplayed();
    // Rejected before any connection is attempted.
    await testConnection("http://example.com", EN.settingsInvalidUrl);
    await testConnection(CLOSED_URL, EN.settingsNotRunning);
  });

  it("keeps the theme and the Ollama address across a restart", async () => {
    await darkRadio().click();
    expect(await theme()).toBe("dark");
    await relaunch();
    expect(await theme()).toBe("dark");
    await tid("nav-settings").click();
    await expect(darkRadio()).toBeSelected();
    await expect(urlInput()).toHaveValue(CLOSED_URL);
  });
});
