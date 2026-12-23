import {
  chordDiagram,
  parseSong,
  songChordDiagrams,
  viewSong,
} from "chord-core";
import { DiagramStrip, SongView } from "chord-render";
import { useId, useMemo, useState } from "react";
import type { Lang } from "../screenshots";
import { t } from "../i18n";
import enSource from "../demo/demo.en.cho?raw";
import heSource from "../demo/demo.he.cho?raw";

const DEMO_SOURCE: Record<Lang, string> = {
  en: enSource,
  he: heSource,
};

export function Demo({ lang }: { lang: Lang }) {
  const song = useMemo(() => parseSong(DEMO_SOURCE[lang]).song, [lang]);
  const [transpose, setTranspose] = useState(0);
  const [capo, setCapo] = useState(0);
  const capoId = useId();
  const view = useMemo(
    () => viewSong(song, { transpose, capo }),
    [song, transpose, capo],
  );
  const entries = useMemo(() => songChordDiagrams(view.song), [view.song]);
  const popover = useMemo(
    () => ({
      lookup: chordDiagram,
      labels: { noDiagram: t(lang, "demo.noDiagram") },
    }),
    [lang],
  );
  const labels = {
    region: t(lang, "demo.diagrams"),
    noDiagram: t(lang, "demo.noDiagram"),
    previousVoicing: t(lang, "demo.prevVoicing"),
    nextVoicing: t(lang, "demo.nextVoicing"),
    voicingOf: (n: number, total: number) =>
      t(lang, "demo.voicingOf", { n, total }),
  };
  const offset = transpose > 0 ? `+${transpose}` : String(transpose);
  return (
    <section id="demo" className="demo" aria-labelledby="demo-title">
      <h2 id="demo-title">{t(lang, "demo.title")}</h2>
      <p>{t(lang, "demo.intro")}</p>
      <div className="demo-controls">
        <div role="group" aria-label={t(lang, "demo.transposeLabel")}>
          <button
            type="button"
            className="btn"
            aria-label={t(lang, "demo.down")}
            onClick={() => setTranspose((n) => Math.max(-11, n - 1))}
          >
            &minus;
          </button>
          <output className="demo-offset" dir="ltr" data-testid="offset">
            {offset}
          </output>
          <button
            type="button"
            className="btn"
            aria-label={t(lang, "demo.up")}
            onClick={() => setTranspose((n) => Math.min(11, n + 1))}
          >
            +
          </button>
        </div>
        <label htmlFor={capoId}>
          {t(lang, "demo.capo")}{" "}
          <select
            id={capoId}
            value={capo}
            onChange={(e) => setCapo(Number(e.target.value))}
          >
            {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <p className="demo-key" aria-live="polite">
          {t(lang, "demo.key")}:{" "}
          <bdi dir="ltr" data-testid="key">
            {view.soundingKey ?? song.key ?? ""}
          </bdi>
          {capo > 0 && view.shapeKey ? (
            <>
              {" "}
              &middot; {t(lang, "demo.shapes")}{" "}
              <bdi dir="ltr" data-testid="shape-key">
                {view.shapeKey}
              </bdi>
            </>
          ) : null}
        </p>
      </div>
      <div className="demo-sheet">
        <SongView song={view.song} chordPopover={popover} />
      </div>
      <DiagramStrip entries={entries} labels={labels} />
    </section>
  );
}
