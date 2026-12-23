import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const root = import.meta.dirname;

export default defineConfig({
  base: "/shir/",
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        index: resolve(root, "index.html"),
        en: resolve(root, "en/index.html"),
        he: resolve(root, "he/index.html"),
        enVerify: resolve(root, "en/verify/index.html"),
        heVerify: resolve(root, "he/verify/index.html"),
      },
    },
  },
});
