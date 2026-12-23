import { describe, expect, it } from "vitest";
import config from "../vite.config";

describe("site scaffold", () => {
  it("serves under the GitHub Pages project path", () => {
    expect(config.base).toBe("/shir/");
  });
});
