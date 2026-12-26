import { lazy, Suspense } from "react";
import { t } from "../i18n";
import type { Lang } from "../screenshots";
import { Downloads, PrimaryDownload } from "./Downloads";
import type { DownloadsProps } from "../useDownloads";
import { Features } from "./Features";
import { pagePath } from "../paths";
import { Layout } from "./Layout";
import { Rich } from "./Rich";

// The demo pulls in chord-core, chord-render and the diagram data: load it on demand.
const Demo = lazy(() => import("./Demo").then((m) => ({ default: m.Demo })));

export type PageProps = Omit<DownloadsProps, "lang"> & { lang: Lang };

export function Landing(props: PageProps) {
  const { lang } = props;
  return (
    <Layout lang={lang} page="landing">
      <section className="hero" aria-labelledby="hero-title">
        <p className="eyebrow">{t(lang, "hero.eyebrow")}</p>
        <h1 id="hero-title">{t(lang, "hero.title")}</h1>
        <p className="lead">{t(lang, "hero.tagline")}</p>
        <div className="hero-actions">
          <PrimaryDownload {...props} />
          <a className="btn" href="#downloads">
            {t(lang, "hero.allDownloads")}
          </a>
        </div>
      </section>
      <Suspense fallback={<div className="demo demo-fallback" />}>
        <Demo lang={lang} />
      </Suspense>
      <Features lang={lang} />
      <Downloads {...props} />
      <section id="privacy" aria-labelledby="privacy-title">
        <h2 id="privacy-title">{t(lang, "privacy.title")}</h2>
        <p>{t(lang, "privacy.body")}</p>
        <p>
          <a href={pagePath(lang, "verify")}>{t(lang, "privacy.more")}</a>
        </p>
      </section>
    </Layout>
  );
}

const SHA = {
  linux: "sha256sum -c --ignore-missing SHA256SUMS.txt",
  windows:
    "Get-FileHash .\\Shir_<version>_windows_x64-setup.exe -Algorithm SHA256",
  macos: "shasum -a 256 -c SHA256SUMS.txt",
} as const;
const GPG = "gpg --verify SHA256SUMS.txt.asc SHA256SUMS.txt";
const KEY_URL =
  "https://github.com/kdcllc/shir/blob/main/docs/release-signing-key.asc";

function Code({ children }: { children: string }) {
  return (
    <pre dir="ltr" tabIndex={0}>
      <code>{children}</code>
    </pre>
  );
}

export function Verify({ lang }: { lang: Lang }) {
  return (
    <Layout lang={lang} page="verify">
      <h1>{t(lang, "verify.title")}</h1>
      <p>
        <Rich text={t(lang, "verify.intro")} />
      </p>
      {(["linux", "windows", "macos"] as const).map((os) => (
        <section key={os} aria-labelledby={`v-${os}`}>
          <h2 id={`v-${os}`}>{t(lang, `verify.${os}`)}</h2>
          <Code>{SHA[os]}</Code>
        </section>
      ))}
      <section aria-labelledby="v-gpg">
        <h2 id="v-gpg">{t(lang, "verify.gpgTitle")}</h2>
        <p>{t(lang, "verify.gpgBody")}</p>
        <Code>{GPG}</Code>
        <p>
          <a href={KEY_URL}>{t(lang, "verify.gpgKey")}</a>
        </p>
      </section>
      <section aria-labelledby="v-upd">
        <h2 id="v-upd">{t(lang, "verify.updatesTitle")}</h2>
        <p>
          <Rich text={t(lang, "verify.updatesBody")} />
        </p>
      </section>
      <section aria-labelledby="v-priv">
        <h2 id="v-priv">{t(lang, "verify.privacyTitle")}</h2>
        <p>{t(lang, "verify.privacyBody")}</p>
      </section>
      <p>
        <a href={pagePath(lang, "landing")}>{t(lang, "verify.back")}</a>
      </p>
    </Layout>
  );
}
