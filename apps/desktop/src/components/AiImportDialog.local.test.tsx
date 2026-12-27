import { act, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { describe, expect, it, vi } from "vitest";
import { AI_SONG_DELIMITER, buildAiPrompt } from "chord-core";
import type { AiReplySong } from "chord-core";
import type { AiPrefs } from "../aiPrefs";
import { OllamaFailure } from "../ollama";
import type { OllamaErrorKind } from "../ollama";
import { STRINGS } from "../strings";
import { AiImportDialog } from "./AiImportDialog";
import type { AiImportDialogProps, LocalModel } from "./AiImportDialog";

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

  it.each([
    ["attach mode", { initial: undefined }],
    ["no model", { readAi: () => ({ ...PREFS, model: null }) }],
  ])("shows the setup hint instead in %s", (_name, props) => {
    const onOpenSettings = vi.fn();
    setup({ ...props, onOpenSettings });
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
    const { pending, generate, cancel, unmount } = setup();
    const errors = vi.spyOn(console, "error");
    run();
    unmount();
    expect(cancel).toHaveBeenCalledExactlyOnceWith(
      generate.mock.calls[0]![0].requestId,
    );
    await act(async () => pending.resolve(REPLY));
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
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
    expect(open !== null).toBe(kind === "unreachable");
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
