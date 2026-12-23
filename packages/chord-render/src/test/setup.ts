import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => {
  cleanup();
});

// svguitar (via svg.js) measures elements with getBBox, which jsdom lacks. A fixed box is
// enough for structure tests; real geometry is covered by bidi/diagrams.bidi.ts.
const svgProto = SVGElement.prototype as unknown as { getBBox?: () => unknown };
if (!svgProto.getBBox) {
  svgProto.getBBox = () => ({ x: 0, y: 0, width: 10, height: 10 });
}
