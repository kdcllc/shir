import { afterEach, describe, expect, it, vi } from "vitest";
import { commands } from "./bindings";
import type { OllamaErrorKind } from "./ollama";
import { OllamaFailure, ollamaClient } from "./ollama";

vi.mock("./bindings", () => ({
  commands: {
    ollamaCheck: vi.fn(),
    ollamaListModels: vi.fn(),
    ollamaGenerate: vi.fn(),
    ollamaCancel: vi.fn(),
  },
}));

const KINDS: OllamaErrorKind[] = [
  "invalidUrl",
  "unreachable",
  "timeout",
  "modelNotFound",
  "http",
  "badResponse",
  "cancelled",
  "notOllama",
];

const request = {
  requestId: "r1",
  baseUrl: "http://localhost:11434",
  model: "m",
  prompt: "p",
  timeoutSecs: 120,
};

afterEach(() => vi.resetAllMocks());

describe("ollamaClient", () => {
  it("resolves ok results to their data and passes the arguments in order", async () => {
    vi.mocked(commands.ollamaCheck).mockResolvedValue({
      status: "ok",
      data: { version: "1" },
    });
    vi.mocked(commands.ollamaListModels).mockResolvedValue({
      status: "ok",
      data: [{ name: "m", sizeBytes: null }],
    });
    vi.mocked(commands.ollamaGenerate).mockResolvedValue({
      status: "ok",
      data: "reply",
    });

    await expect(ollamaClient.check("u")).resolves.toEqual({ version: "1" });
    await expect(ollamaClient.listModels("u")).resolves.toEqual([
      { name: "m", sizeBytes: null },
    ]);
    await expect(ollamaClient.generate(request)).resolves.toBe("reply");
    await ollamaClient.cancel("r1");

    expect(commands.ollamaCheck).toHaveBeenCalledWith("u");
    expect(commands.ollamaListModels).toHaveBeenCalledWith("u");
    expect(commands.ollamaGenerate).toHaveBeenCalledWith(
      "r1",
      "http://localhost:11434",
      "m",
      "p",
      120,
    );
    expect(commands.ollamaCancel).toHaveBeenCalledWith("r1");
  });

  it.each(KINDS)("throws OllamaFailure for a %s error", async (kind) => {
    const failed = {
      status: "error",
      error: { kind, message: `why ${kind}` },
    } as const;
    vi.mocked(commands.ollamaCheck).mockResolvedValue(failed);
    vi.mocked(commands.ollamaListModels).mockResolvedValue(failed);
    vi.mocked(commands.ollamaGenerate).mockResolvedValue(failed);

    for (const call of [
      ollamaClient.check("u"),
      ollamaClient.listModels("u"),
      ollamaClient.generate(request),
    ]) {
      const error: unknown = await call.catch((e: unknown) => e);
      expect(error).toBeInstanceOf(OllamaFailure);
      expect(error).toMatchObject({ kind, message: `why ${kind}` });
    }
  });
});
