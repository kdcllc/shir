import { useState } from "react";
import { t, type StringKey } from "../i18n";
import { screenshotPath, type Lang, type ScreenshotName } from "../screenshots";
import { Rich } from "./Rich";

const FEATURES: readonly { id: string; shot: ScreenshotName }[] = [
  { id: "library", shot: "library" },
  { id: "rtl", shot: "library" },
  { id: "transpose", shot: "diagrams" },
  { id: "diagrams", shot: "diagrams" },
  { id: "editor", shot: "editor" },
  { id: "setlist", shot: "setlist" },
  { id: "import", shot: "editor" },
  { id: "updates", shot: "about" },
];

function Shot({
  name,
  lang,
  alt,
}: {
  name: ScreenshotName;
  lang: Lang;
  alt: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <img
      className="shot"
      src={`${import.meta.env.BASE_URL}${screenshotPath(name, lang)}`}
      alt={alt}
      width={1280}
      height={800}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

export function Features({ lang }: { lang: Lang }) {
  return (
    <section id="features" aria-labelledby="features-title">
      <h2 id="features-title">{t(lang, "features.title")}</h2>
      <div className="feature-grid">
        {FEATURES.map((f) => (
          <article key={f.id} className="feature" data-feature={f.id}>
            <h3>{t(lang, `features.${f.id}.title` as StringKey)}</h3>
            <p>
              <Rich text={t(lang, `features.${f.id}.body` as StringKey)} />
            </p>
            <Shot
              name={f.shot}
              lang={lang}
              alt={t(lang, `features.alt.${f.id}` as StringKey)}
            />
          </article>
        ))}
      </div>
    </section>
  );
}
