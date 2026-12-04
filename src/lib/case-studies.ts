import { getCollection, type CollectionEntry } from "astro:content";
import { DEFAULT_LOCALE, LOCALES, localePath, type Locale } from "../i18n";
import type { ServiceSlug } from "./services";

export type CaseStudy = CollectionEntry<"caseStudies">;

/**
 * A translation of a case study is a file with the same name in a folder
 * named after the language: `nl/vattenfall.md` is the Dutch version of
 * `vattenfall.md`. A case study without a translation is shown in English.
 */
export function caseStudyLocale(study: CaseStudy): Locale {
  const prefix = study.id.split("/")[0];
  return study.id.includes("/") && (LOCALES as readonly string[]).includes(prefix)
    ? (prefix as Locale)
    : DEFAULT_LOCALE;
}

/** The slug in the URL, the same in every language. */
export function caseStudySlug(study: CaseStudy): string {
  return caseStudyLocale(study) === DEFAULT_LOCALE
    ? study.id
    : study.id.slice(caseStudyLocale(study).length + 1);
}

export function caseStudyHref(
  study: CaseStudy,
  locale: Locale = caseStudyLocale(study),
): string {
  return localePath(`/case-studies/${caseStudySlug(study)}/`, locale);
}

/**
 * The case studies a visitor may see, in listing order, in the given
 * language. Drafts are part of that in development, so they can be read
 * and reviewed in place, and are left out of every production build.
 */
export async function getCaseStudies(
  locale: Locale = DEFAULT_LOCALE,
): Promise<CaseStudy[]> {
  const all = await getCollection(
    "caseStudies",
    (study) => !study.data.draft || import.meta.env.DEV,
  );
  const originals = all.filter((study) => caseStudyLocale(study) === DEFAULT_LOCALE);
  const studies =
    locale === DEFAULT_LOCALE
      ? originals
      : originals.map(
          (original) =>
            all.find(
              (study) =>
                caseStudyLocale(study) === locale &&
                caseStudySlug(study) === original.id,
            ) ?? original,
        );
  return studies.sort((a, b) => a.data.order - b.data.order);
}

export async function caseStudiesForService(
  service: ServiceSlug,
  locale: Locale = DEFAULT_LOCALE,
): Promise<CaseStudy[]> {
  const studies = await getCaseStudies(locale);
  return studies.filter((study) => study.data.services.includes(service));
}

/** The case study with this slug, when a visitor may see it. */
export async function findCaseStudy(
  slug: string,
  locale: Locale = DEFAULT_LOCALE,
): Promise<CaseStudy | undefined> {
  const studies = await getCaseStudies(locale);
  return studies.find((study) => caseStudySlug(study) === slug);
}
