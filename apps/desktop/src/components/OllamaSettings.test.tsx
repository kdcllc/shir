import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { readAiPrefs, storeAiPrefs } from "../aiPrefs";
import { i18n } from "../i18n";
import { STRINGS } from "../strings";
import { OllamaSettings } from "./OllamaSettings";

const URL_ = "http://localhost:11434";

function fake(names: string[] = ["llama3.2", "qwen"]) {
  return {
    check: vi.fn(async () => ({ version: "0.5.1" })),
    listModels: vi.fn(async () =>
      names.map((name) => ({ name, sizeBytes: null })),
    ),
  };
}

const select = () =>
  screen.getByRole("combobox", { name: STRINGS.settingsModel });
const test_ = () =>
  fireEvent.click(
    screen.getByRole("button", { name: STRINGS.settingsTestConnection }),
  );

describe("OllamaSettings", () => {
  it("loads models on mount and persists the choice", async () => {
    const client = fake();
    render(<OllamaSettings client={client} />);
    await screen.findByRole("option", { name: "qwen" });
    expect(client.listModels).toHaveBeenCalledWith(URL_);
    fireEvent.change(select(), { target: { value: "qwen" } });
    expect(readAiPrefs().model).toBe("qwen");
  });

  it("shows the version and reloads models after a successful test", async () => {
    const client = fake();
    render(<OllamaSettings client={client} />);
    test_();
    expect(await screen.findByText(/0\.5\.1/)).toBeInTheDocument();
    await waitFor(() => expect(client.listModels).toHaveBeenCalledTimes(2));
  });

  it.each([
    ["unreachable", "settingsNotRunning"],
    ["timeout", "settingsTimeout"],
    ["invalidUrl", "settingsInvalidUrl"],
    ["http", "settingsConnectionFailed"],
    ["badResponse", "settingsConnectionFailed"],
    ["modelNotFound", "settingsConnectionFailed"],
    ["notOllama", "settingsNotOllama"],
  ] as const)("localizes the %s error", async (kind, key) => {
    const client = fake();
    client.check.mockRejectedValue({ kind });
    render(<OllamaSettings client={client} />);
    test_();
    expect(await screen.findByText(STRINGS[key])).toBeInTheDocument();
  });

  it("says nothing when the load on open fails, but reports a Refresh", async () => {
    const client = fake();
    client.listModels.mockRejectedValue({ kind: "unreachable" });
    render(<OllamaSettings client={client} />);
    await act(async () => undefined);
    expect(client.listModels).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    fireEvent.click(
      screen.getByRole("button", { name: STRINGS.settingsRefreshModels }),
    );
    expect(
      await screen.findByText(STRINGS.settingsNotRunning),
    ).toBeInTheDocument();
  });

  it("reserves three lines for the status region", () => {
    const css = readFileSync(
      resolve(import.meta.dirname, "OllamaSettings.module.css"),
      "utf8",
    );
    const rule = /^\.status \{([^}]*)\}/m.exec(css)?.[1] ?? "";
    expect(rule).toContain("line-height: 1.5;");
    expect(rule).toContain("min-block-size: 4.5em;");
    expect(css).toMatch(/\.status p \{\s*margin-block: 0;/);
  });

  it("says when no models are installed", async () => {
    render(<OllamaSettings client={fake([])} />);
    expect(
      await screen.findByText(STRINGS.settingsNoModels),
    ).toBeInTheDocument();
  });

  it("warns about a stored model that is missing and keeps it", async () => {
    storeAiPrefs(window.localStorage, { ...readAiPrefs(), model: "gone" });
    render(<OllamaSettings client={fake()} />);
    expect(await screen.findByText(/gone.*is not installed/)).toBeVisible();
    expect(select()).toHaveValue("gone");
    expect(readAiPrefs().model).toBe("gone");
  });

  it("saves the URL on blur and Enter, blank meaning the default", () => {
    render(<OllamaSettings client={fake()} />);
    const url = screen.getByRole("textbox", {
      name: STRINGS.settingsOllamaUrl,
    });
    fireEvent.change(url, { target: { value: "http://127.0.0.1:1" } });
    fireEvent.blur(url);
    expect(readAiPrefs().baseUrl).toBe("http://127.0.0.1:1");
    fireEvent.change(url, { target: { value: "  " } });
    fireEvent.keyDown(url, { key: "Enter" });
    expect(readAiPrefs().baseUrl).toBe(URL_);
    expect(url).toHaveValue(URL_);
  });

  it.each([
    ["1", 10],
    ["9999", 600],
    ["45", 45],
    ["", 120],
  ])("clamps the timeout %j to %i", (typed, expected) => {
    render(<OllamaSettings client={fake()} />);
    const input = screen.getByRole("spinbutton", {
      name: STRINGS.settingsRequestTimeout,
    });
    fireEvent.change(input, { target: { value: typed } });
    fireEvent.blur(input);
    expect(input).toHaveValue(expected);
    expect(readAiPrefs().timeoutSecs).toBe(expected);
  });

  it("re-translates status messages after a language switch", async () => {
    const client = fake();
    client.check.mockRejectedValue({ kind: "unreachable" });
    render(<OllamaSettings client={client} />);
    test_();
    await screen.findByText(STRINGS.settingsNotRunning);
    await act(() => i18n.changeLanguage("he"));
    expect(screen.getByRole("status")).toHaveTextContent(
      i18n.t("settingsNotRunning"),
    );
    expect(screen.queryByText(STRINGS.settingsNotRunning)).toBeNull();
  });
});
