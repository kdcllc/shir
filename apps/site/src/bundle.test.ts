import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const assets = path.resolve(import.meta.dirname, "../dist/assets");
const built = existsSync(assets);
const LIMIT = 300_000;

describe("site bundle", () => {
  it.skipIf(!built)(
    `keeps the entry chunk under ${LIMIT} bytes and splits the rest (skipped when apps/site/dist is absent: run the site build first)`,
    () => {
      const js = readdirSync(assets).filter((f) => f.endsWith(".js"));
      const entries = js.filter((f) => f.startsWith("entry-"));
      expect(entries.length).toBeGreaterThan(0);
      for (const f of entries) {
        expect(statSync(path.join(assets, f)).size, f).toBeLessThan(LIMIT);
      }
      expect(js.length).toBeGreaterThan(entries.length);
    },
  );
});
