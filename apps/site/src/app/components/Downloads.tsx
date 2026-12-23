import { RELEASES_URL, formatSize, pickDownload } from "../downloads";
import { useDownloads, type DownloadsProps } from "../useDownloads";
import { t } from "../i18n";
import { Rich } from "./Rich";

export function PrimaryDownload(props: DownloadsProps) {
  const { lang } = props;
  const state = useDownloads(props);
  if (state.kind === "loading") {
    return <p className="muted">{t(lang, "downloads.loading")}</p>;
  }
  const picked =
    state.kind === "ok"
      ? pickDownload(state.release.assets, state.platform)
      : null;
  if (state.kind === "failed" || !picked?.primary) {
    return (
      <a className="btn btn-primary" href={RELEASES_URL}>
        {t(lang, "downloads.fallbackLink")}
      </a>
    );
  }
  const a = picked.primary;
  return (
    <div className="primary-download">
      <a className="btn btn-primary" href={a.url || RELEASES_URL}>
        {t(lang, "downloads.primary", {
          platform: t(lang, `downloads.platform.${a.os}`),
        })}
      </a>
      <p className="muted" dir="auto">
        {t(lang, "downloads.version", {
          version: state.kind === "ok" ? state.release.version : "",
        })}
        {" · "}
        <bdi dir="ltr">{formatSize(a.size)}</bdi>
      </p>
    </div>
  );
}

export function Downloads(props: DownloadsProps) {
  const { lang } = props;
  const state = useDownloads(props);
  return (
    <section id="downloads" aria-labelledby="downloads-title">
      <h2 id="downloads-title">{t(lang, "downloads.title")}</h2>
      {state.kind === "loading" ? (
        <p className="muted">{t(lang, "downloads.loading")}</p>
      ) : null}
      {state.kind === "failed" ? (
        <p>
          {t(lang, "downloads.fallback")}{" "}
          <a href={RELEASES_URL}>{t(lang, "downloads.fallbackLink")}</a>
        </p>
      ) : null}
      {state.kind === "ok" ? (
        <>
          <p>
            {t(lang, "downloads.version", { version: state.release.version })}
          </p>
          {pickDownload(state.release.assets, state.platform).primary ? null : (
            <p>
              {t(lang, "downloads.noAsset")}{" "}
              <a href={RELEASES_URL}>{t(lang, "downloads.fallbackLink")}</a>
            </p>
          )}
          <ul className="asset-list">
            {state.release.assets.map((a) => (
              <li key={a.name}>
                <a href={a.url || RELEASES_URL} dir="ltr">
                  {a.name}
                </a>{" "}
                <span className="muted">
                  {t(lang, `downloads.platform.${a.os}`)},{" "}
                  {t(lang, `downloads.arch.${a.arch}`)},{" "}
                  <bdi dir="ltr">{formatSize(a.size)}</bdi>
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <p>{t(lang, "downloads.reinstall")}</p>
      <ul className="hints">
        {(["windows", "macos", "linux"] as const).map((os) => (
          <li key={os}>
            <Rich text={t(lang, `downloads.hint.${os}`)} />
          </li>
        ))}
      </ul>
    </section>
  );
}
