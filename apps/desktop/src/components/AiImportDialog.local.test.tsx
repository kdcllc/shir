import { act, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { describe, expect, it, vi } from "vitest";
import { AI_SONG_DELIMITER, buildAiPrompt, parseAiReply } from "chord-core";
import type { AiReplySong } from "chord-core";
import type { AiPrefs } from "../aiPrefs";
import { OllamaFailure } from "../ollama";
import type { OllamaErrorKind } from "../ollama";
import { STRINGS } from "../strings";
import { AiImportDialog } from "./AiImportDialog";
import type { AiImportDialogProps, LocalModel } from "./AiImportDialog";

vi.mock("chord-core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("chord-core")>();
  return { ...actual, parseAiReply: vi.fn(actual.parseAiReply) };
});

const ONE = "{title: Garden Gate}\n[C]Open the [G]gate";
const TWO = "{title: River Bend}\n[Am]Follow the [F]water";
const REPLY = `\`\`\`chordpro\n${ONE}\n${AI_SONG_DELIMITER}\n${TWO}\n\`\`\``;

const PREFS: AiPrefs = {
  baseUrl: "http://localhost:11434",
  model: "llama3.2",
  timeoutSecs: 45,
};
const DOC = { sourceName: "sheet.docx", text: "Am  G\nla la la" };

function deferred() {
  let resolve!: (text: string) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<string>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function setup(props: Partial<AiImportDialogProps> = {}) {
  const pending = deferred();
  const generate = vi.fn<LocalModel["generate"]>(() => pending.promise);
  const cancel = vi.fn<LocalModel["cancel"]>(() => Promise.resolve());
  const onImport = vi.fn<(songs: AiReplySong[]) => void>();
  const view = render(
    <StrictMode>
      <AiImportDialog
        initial={DOC}
        pickDocument={() => Promise.resolve(undefined)}
        onImport={onImport}
        onCancel={() => undefined}
        localModel={{ generate, cancel }}
        readAi={() => PREFS}
        {...props}
      />
    </StrictMode>,
  );
  return { ...view, pending, generate, cancel, onImport };
}

const runButton = () =>
  screen.queryByRole("button", { name: STRINGS.localModelRun });
const run = () => fireEvent.click(runButton()!);
const stopRun = () =>
  screen.getByRole("button", { name: STRINGS.localModelCancel });
const reply = () =>
  screen.getByRole("textbox", {
    name: STRINGS.aiReplyLabel,
  }) as HTMLTextAreaElement;
const setupButton = () =>
  screen.queryByRole("button", { name: STRINGS.localModelSetup });

describe("AiImportDialog with a local model", () => {
  it("offers the run button with the model name for text and a model", () => {
    setup({ onOpenSettings: vi.fn() });
    expect(runButton()).toBeInTheDocument();
    expect(screen.getByText(/llama3\.2/)).toBeInTheDocument();
    expect(setupButton()).toBeNull();
  });

  it("describes the run button with the model name", () => {
    setup();
    const id = runButton()!.getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(id)?.textContent).toContain("llama3.2");
  });

  it("says a configured model needs the text in attach mode", () => {
    setup({ initial: undefined, onOpenSettings: vi.fn() });
    expect(runButton()).toBeNull();
    expect(screen.getByText(STRINGS.localModelNeedsText)).toBeInTheDocument();
    expect(screen.queryByText(STRINGS.localModelSetupHint)).toBeNull();
    expect(setupButton()).toBeNull();
  });

  it.each([
    ["text mode", {}],
    ["attach mode", { initial: undefined }],
  ])("offers setup in %s without a model", (_name, props) => {
    const onOpenSettings = vi.fn();
    setup({
      ...props,
      readAi: () => ({ ...PREFS, model: null }),
      onOpenSettings,
    });
    expect(runButton()).toBeNull();
    expect(screen.getByText(STRINGS.localModelSetupHint)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: STRINGS.hintAiImport }),
    ).toBeInTheDocument();
    fireEvent.click(setupButton()!);
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it("has no settings button without onOpenSettings", () => {
    setup({ readAi: () => ({ ...PREFS, model: null }) });
    expect(setupButton()).toBeNull();
  });

  it("sends the prompt, shows progress, then lists and reviews the songs", async () => {
    const { pending, generate, onImport } = setup();
    run();
    expect(generate).toHaveBeenCalledTimes(1);
    const req = generate.mock.calls[0]![0];
    expect(req).toEqual({
      requestId: expect.stringMatching(/.+/),
      baseUrl: PREFS.baseUrl,
      model: PREFS.model,
      timeoutSecs: PREFS.timeoutSecs,
      prompt: buildAiPrompt({ mode: "text", ...DOC }),
    });
    expect(screen.getByText(STRINGS.localModelRunning)).toHaveAttribute(
      "aria-live",
      "polite",
    );
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(document.activeElement).toBe(stopRun());
    expect(
      screen.getAllByRole("button", { name: STRINGS.cancel }),
    ).toHaveLength(1);
    for (const radio of screen.getAllByRole("radio")) {
      expect(radio).toBeDisabled();
    }
    expect(
      screen.getByRole("button", { name: STRINGS.aiPickDocument }),
    ).toBeDisabled();

    await act(async () => pending.resolve(REPLY));
    expect(reply().value).toBe(REPLY);
    expect(screen.queryByText(STRINGS.localModelRunning)).toBeNull();
    expect(screen.getAllByTestId("ai-song").map((s) => s.textContent)).toEqual([
      "Garden Gate",
      "River Bend",
    ]);
    fireEvent.click(screen.getByTestId("ai-review"));
    expect(onImport.mock.calls[0]![0].map((s) => s.chordpro)).toEqual([
      `${ONE}\n`,
      `${TWO}\n`,
    ]);
    fireEvent.change(reply(), { target: { value: "edited" } });
    expect(reply().value).toBe("edited");
  });

  it("cancels the same request and ignores its late reply", async () => {
    const { pending, generate, cancel } = setup();
    run();
    fireEvent.click(stopRun());
    expect(cancel).toHaveBeenCalledExactlyOnceWith(
      generate.mock.calls[0]![0].requestId,
    );
    expect(screen.getByText(STRINGS.localModelCancelled)).toHaveAttribute(
      "role",
      "status",
    );
    expect(document.activeElement).toBe(runButton());
    await act(async () => pending.resolve(REPLY));
    expect(reply().value).toBe("");
    expect(screen.queryByTestId("ai-songs")).toBeNull();
  });

  it("cancels when closed while running and ignores the late reply", async () => {
    const { pending, generate, cancel, onImport, unmount } = setup();
    vi.mocked(parseAiReply).mockClear();
    run();
    unmount();
    expect(cancel).toHaveBeenCalledExactlyOnceWith(
      generate.mock.calls[0]![0].requestId,
    );
    await act(async () => pending.resolve(REPLY));
    // The closed dialog does nothing with the reply, not even read its songs.
    expect(parseAiReply).not.toHaveBeenCalled();
    expect(screen.queryByTestId("ai-songs")).toBeNull();
    expect(onImport).not.toHaveBeenCalled();
  });

  it("does not cancel when closed while idle", () => {
    const { cancel, unmount } = setup();
    unmount();
    expect(cancel).not.toHaveBeenCalled();
  });

  it.each<[OllamaErrorKind, string]>([
    ["unreachable", STRINGS.localModelNotRunning],
    ["timeout", STRINGS.localModelTimeout],
    [
      "modelNotFound",
      "The model \u2068llama3.2\u2069 was not found. Choose another in Settings.",
    ],
    ["invalidUrl", STRINGS.localModelInvalidUrl],
    ["cancelled", STRINGS.localModelCancelled],
    ["http", "The local model failed: \u2068boom\u2069"],
    ["notOllama", STRINGS.localModelNotRunning],
  ])("shows the message for %s", async (kind, message) => {
    const onOpenSettings = vi.fn();
    const { pending } = setup({ onOpenSettings });
    run();
    await act(async () => pending.reject(new OllamaFailure(kind, "boom")));
    expect(
      screen.getByRole(kind === "cancelled" ? "status" : "alert").textContent,
    ).toBe(message);
    const open = screen.queryByRole("button", {
      name: STRINGS.localModelOpenSettings,
    });
    expect(open !== null).toBe(kind === "unreachable" || kind === "notOllama");
    if (open !== null) {
      fireEvent.click(open);
      expect(onOpenSettings).toHaveBeenCalledTimes(1);
    }
    // Copy/paste stays usable.
    expect(runButton()).toBeEnabled();
    expect(screen.getByTestId("ai-copy")).toBeEnabled();
    fireEvent.change(reply(), { target: { value: REPLY } });
    fireEvent.click(screen.getByTestId("ai-parse"));
    expect(screen.getAllByTestId("ai-song")).toHaveLength(2);
  });

  it("has no Open Settings button for unreachable without the callback", async () => {
    const { pending } = setup();
    run();
    await act(async () =>
      pending.reject(new OllamaFailure("unreachable", "boom")),
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: STRINGS.localModelOpenSettings }),
    ).toBeNull();
  });
});
