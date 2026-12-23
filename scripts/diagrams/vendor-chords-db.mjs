// One-off vendoring of the chord fingering data. Run: node scripts/diagrams/vendor-chords-db.mjs
// The app never fetches this at runtime.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const REPO = "tabsy-gr/chords-db";
const COMMIT = "43f8b4a7ba7b61b90bb48f8721ae918a4f421d64";
const PATH = "lib/guitar.json";
const URL = `https://raw.githubusercontent.com/${REPO}/${COMMIT}/${PATH}`;
const OUT = join(
  import.meta.dirname,
  "..",
  "..",
  "packages",
  "chord-core",
  "src",
  "diagram",
);

const res = await fetch(URL);
if (res.status !== 200) {
  console.error(`refusing to write: HTTP ${res.status} for ${URL}`);
  process.exit(1);
}
const raw = Buffer.from(await res.arrayBuffer());
const src = JSON.parse(raw.toString("utf8"));
// Real schema at the pinned commit: { instrument: { keys, suffixes, ... }, chords: { <key>: [{ key, suffix, voicings }] } }
// and voicings carry absolute frets (no baseFret, no `positions`). Voicings are kept in id order.
const inst = src?.instrument;
if (
  !inst ||
  !Array.isArray(inst.keys) ||
  !Array.isArray(inst.suffixes) ||
  !src.chords ||
  typeof src.chords !== "object"
) {
  console.error(
    "refusing to write: JSON lacks `chords` or `instrument.keys/suffixes`",
  );
  process.exit(1);
}
/** @param {{ id?: unknown }} v */
const idNum = (v) =>
  Number(
    String(v.id ?? "")
      .split("/")
      .pop(),
  ) || 0;
/** @type {Record<string, unknown[]>} */
const chords = {};
for (const [k, list] of Object.entries(src.chords)) {
  chords[k] = list.map((/** @type {any} */ c) => ({
    key: c.key,
    suffix: c.suffix,
    voicings: [...c.voicings]
      .sort((x, y) => idNum(x) - idNum(y))
      .map((/** @type {any} */ v) => {
        /** @type {{ frets: unknown, fingers: unknown, barres?: unknown, capo?: boolean }} */
        const o = { frets: v.frets, fingers: v.fingers };
        if (v.barres && v.barres.length > 0) o.barres = v.barres;
        if (v.capo) o.capo = true;
        return o;
      }),
  }));
}
const trimmed = { keys: inst.keys, suffixes: inst.suffixes, chords };
writeFileSync(join(OUT, "guitar.json"), JSON.stringify(trimmed) + "\n");
const provenance = {
  repo: REPO,
  commit: COMMIT,
  path: PATH,
  sourceSha256: createHash("sha256").update(raw).digest("hex"),
  trimmed: true,
};
writeFileSync(
  join(OUT, "guitar.provenance.json"),
  JSON.stringify(provenance, null, 2) + "\n",
);
console.log("wrote guitar.json and guitar.provenance.json");
