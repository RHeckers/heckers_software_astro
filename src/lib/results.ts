/**
 * The results strip on the home page: one result per client, four
 * clients. Two are figures, two are outcomes without a number, because no
 * number for them is confirmed. Each one is told in full in its case
 * study. Add or change an entry only when the client work behind it is
 * confirmed.
 */
import { DEFAULT_LOCALE, type Locale, type Localized } from "../i18n";

export interface Result {
  id: "vattenfall" | "wit-gele-kruis" | "marel" | "dh-automation";
  /** The figure or outcome, as shown. */
  value: string;
  /** What it measures, in one line. */
  label: string;
  client: string;
  /** Slug of the case study that tells the story behind it. */
  caseStudy: string;
}

export const RESULTS: readonly Result[] = [
  {
    id: "vattenfall",
    value: "3.4 → 4.2",
    label: "app store rating, out of 5, for 2M+ customers",
    client: "Vattenfall",
    caseStudy: "vattenfall",
  },
  {
    id: "wit-gele-kruis",
    value: "20%",
    label: "productivity gain for 40+ front-end developers",
    client: "Wit-Gele Kruis",
    caseStudy: "wit-gele-kruis",
  },
  {
    id: "marel",
    value: "1 monorepo",
    label: "for every front-end app, with faster builds, tests and lint",
    client: "Marel",
    caseStudy: "marel",
  },
  {
    id: "dh-automation",
    value: "Production",
    label: "ready in 3 months with 1 developer",
    client: "DH Automation",
    caseStudy: "dh-automation",
  },
] as const;

/** The wording that differs per language; `RESULTS` is the English one. */
const TRANSLATIONS: Partial<
  Localized<Record<Result["id"], Pick<Result, "value" | "label">>>
> = {
  nl: {
    vattenfall: {
      value: "3.4 → 4.2",
      label: "app store-beoordeling, uit 5, voor 2M+ klanten",
    },
    "wit-gele-kruis": {
      value: "20%",
      label: "productiviteitswinst voor 40+ front-end developers",
    },
    marel: {
      value: "1 monorepo",
      label: "voor elke front-end app, met snellere builds, tests en lint",
    },
    "dh-automation": {
      value: "Productieklaar",
      label: "in 3 maanden met 1 developer",
    },
  },
};

/** The results in the given language. */
export function results(locale: Locale = DEFAULT_LOCALE): readonly Result[] {
  if (locale === DEFAULT_LOCALE) return RESULTS;
  return RESULTS.map((result) => ({
    ...result,
    ...TRANSLATIONS[locale]?.[result.id],
  }));
}

export function getResult(
  id: Result["id"],
  locale: Locale = DEFAULT_LOCALE,
): Result {
  const result = results(locale).find((item) => item.id === id);
  if (!result) throw new Error(`Unknown result: ${id}`);
  return result;
}
