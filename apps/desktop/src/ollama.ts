import { commands } from "./bindings";
import type {
  OllamaError,
  OllamaErrorKind,
  OllamaModel,
  OllamaVersion,
} from "./bindings";

export type { OllamaError, OllamaErrorKind, OllamaModel, OllamaVersion };

export class OllamaFailure extends Error {
  readonly kind: OllamaErrorKind;

  constructor(kind: OllamaErrorKind, message: string) {
    super(message);
    this.name = "OllamaFailure";
    this.kind = kind;
  }
}

export interface OllamaGenerateRequest {
  requestId: string;
  baseUrl: string;
  model: string;
  prompt: string;
  timeoutSecs: number;
}

type CommandResult<T> =
  { status: "ok"; data: T } | { status: "error"; error: OllamaError };

async function unwrap<T>(pending: Promise<CommandResult<T>>): Promise<T> {
  const result = await pending;
  if (result.status === "ok") return result.data;
  throw new OllamaFailure(result.error.kind, result.error.message);
}

/** The only UI access to the Ollama commands. */
export const ollamaClient = {
  check: (baseUrl: string): Promise<OllamaVersion> =>
    unwrap(commands.ollamaCheck(baseUrl)),
  listModels: (baseUrl: string): Promise<OllamaModel[]> =>
    unwrap(commands.ollamaListModels(baseUrl)),
  generate: ({
    requestId,
    baseUrl,
    model,
    prompt,
    timeoutSecs,
  }: OllamaGenerateRequest): Promise<string> =>
    unwrap(
      commands.ollamaGenerate(requestId, baseUrl, model, prompt, timeoutSecs),
    ),
  cancel: async (requestId: string): Promise<void> => {
    await commands.ollamaCancel(requestId);
  },
};
