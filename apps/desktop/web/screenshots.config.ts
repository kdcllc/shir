import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

// Separate from playwright.config.ts: `test:web` only collects *.web.ts, and this
// config only collects the capture script. The frontend is built into an OS temp
// dir so the Tauri build's apps/desktop/dist is never written.
const port = 4410;
const baseURL = `http://127.0.0.1:${port}`;
const outDir = join(tmpdir(), "shir-shots-dist");

export default defineConfig({
  testDir: ".",
  testMatch: "screenshots.capture.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL,
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
        deviceScaleFactor: 1,
      },
    },
  ],
  webServer: {
    command: `pnpm exec vite build --outDir "${outDir}" --emptyOutDir && pnpm exec vite preview --outDir "${outDir}" --host 127.0.0.1 --port ${port} --strictPort`,
    cwd: "..",
    url: baseURL,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
