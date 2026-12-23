import type { ReactNode } from "react";
import { t } from "../i18n";
import { pagePath, type PageId } from "../paths";
import type { Lang } from "../screenshots";

const REPO = "https://github.com/kdcllc/shir";
export function Layout({
  lang,
  page,
  children,
}: {
  lang: Lang;
  page: PageId;
  children: ReactNode;
}) {
  return (
    <>
      <a className="skip" href="#main">
        {t(lang, "a11y.skip")}
      </a>
      <header className="site-header">
        <a className="brand" href={pagePath(lang, "landing")}>
          <span className="brand-mark" aria-hidden="true">
            {"\u266A"}
          </span>
          {t(lang, "nav.name")}
        </a>
        <nav aria-label={t(lang, "a11y.langNav")} className="lang-toggle">
          {(["en", "he"] as const).map((l) => (
            <a
              key={l}
              href={pagePath(l, page)}
              lang={l}
              hrefLang={l}
              aria-current={l === lang ? "page" : undefined}
            >
              {t(l, l === "en" ? "nav.langEn" : "nav.langHe")}
            </a>
          ))}
        </nav>
      </header>
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <footer className="site-footer">
        <a href={REPO}>{t(lang, "footer.github")}</a>
        <a href={`${REPO}/releases`}>{t(lang, "footer.releases")}</a>
        <a href={pagePath(lang, "verify")}>{t(lang, "footer.verify")}</a>
        <a href={REPO}>{t(lang, "footer.license")}</a>
      </footer>
    </>
  );
}
