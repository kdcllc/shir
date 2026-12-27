import "@testing-library/jest-dom/vitest";
import { afterEach, beforeAll, beforeEach } from "vitest";
import { cleanup } from "@testing-library/react";
import { i18n, initI18n } from "../i18n";
import { applyDocumentLocale, LOCALE_STORAGE_KEY } from "../i18n/locale";

beforeAll(() => {
  initI18n("en");
});

beforeEach(() => {
  window.localStorage.removeItem("shir.settings");
  window.localStorage.removeItem("shir.ai");
  window.localStorage.removeItem("shir.help");
  // Keeps the first-run tour out of unrelated tests; tour tests delete the flag.
  window.__SHIR_NO_TOUR__ = true;
});

afterEach(() => {
  cleanup();
  void i18n.changeLanguage("en");
  window.localStorage.removeItem(LOCALE_STORAGE_KEY);
  window.localStorage.removeItem("shir.library");
  window.localStorage.removeItem("shir.diagrams");
  window.localStorage.removeItem("shir.updates");
  applyDocumentLocale(document, "en");
});

// svguitar (via svg.js) measures elements with getBBox, which jsdom lacks. A fixed box is
// enough for structure tests; real geometry is covered by web/diagrams.web.ts.
const svgProto = SVGElement.prototype as unknown as { getBBox?: () => unknown };
if (!svgProto.getBBox) {
  svgProto.getBBox = () => ({ x: 0, y: 0, width: 10, height: 10 });
}
