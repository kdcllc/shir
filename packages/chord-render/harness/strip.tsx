import { chordDiagram } from "chord-core";
import { createRoot } from "react-dom/client";
// Imported directly, not through the package index, so that no SongView CSS is loaded.
import { DiagramStrip } from "../src/DiagramStrip";

const params = new URLSearchParams(window.location.search);
const entries = ["C", "G"].map((chord) => ({
  chord,
  diagram: chordDiagram(chord),
}));
const labels = {
  region: "Chord diagrams",
  noDiagram: "No diagram",
  previousVoicing: "Previous voicing",
  nextVoicing: "Next voicing",
  voicingOf: (n: number, total: number) => `${n} of ${total}`,
};

const host = document.getElementById("root");
if (host) {
  createRoot(host).render(
    <main dir={params.get("dir") === "rtl" ? "rtl" : "ltr"}>
      <DiagramStrip
        entries={entries}
        labels={labels}
        variant={params.get("variant") === "print" ? "print" : "screen"}
      />
    </main>,
  );
}
