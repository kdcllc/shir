import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const port = Number(process.env.SHIR_BIDI_PORT || 1421);

// Dev-only bidi harness: serves local files only (workspace packages).
export default defineConfig({
  root: "harness",
  plugins: [react()],
  server: {
    port,
    strictPort: true,
    host: "127.0.0.1",
    fs: { allow: ["../../.."] },
  },
});
