import type { Lang } from "./screenshots";

export type PageId = "landing" | "verify";

export function pagePath(lang: Lang, page: PageId): string {
  return `${import.meta.env.BASE_URL}${lang}/${page === "verify" ? "verify/" : ""}`;
}

export function readPageConfig(doc: Document): { lang: Lang; page: PageId } {
  const lang: Lang = doc.documentElement.lang === "he" ? "he" : "en";
  const page: PageId =
    doc.body.dataset.page === "verify" ? "verify" : "landing";
  return { lang, page };
}
