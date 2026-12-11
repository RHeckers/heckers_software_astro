/**
 * Fixed prices for the bounded parts of each service, in euro excluding VAT.
 *
 * PLACEHOLDER VALUES. Set the real numbers before publishing. Everything on
 * the service pages that shows a price reads from here, so this is the only
 * file to change.
 *
 * Ongoing or project-sized work (execution sprints, a quarter of
 * enablement, application development) is never priced here; those tiers
 * say "on quote" on the page.
 */
import { DEFAULT_LOCALE, type Locale, type Localized } from "../i18n";

export const PRICING = {
  assessment: {
    /** Architecture Scan. One week: one app or monorepo section, top-ten findings. */
    minimum: 4900,
    /** Architecture Roadmap. Two to three weeks: whole workspace, interviews, roadmap. */
    standard: 12900,
  },
  workshops: {
    /** One day, twelve seats included. */
    oneDay: 1899,
    /** Two days, twelve seats included. */
    twoDays: 2849,
    /** Each seat above twelve, per workshop day. */
    extraSeatPerDay: 50,
  },
  /* Application development is quoted per project and has no fixed
     prices, so nothing for it lives here. */
} as const;

const format = (tag: string) =>
  new Intl.NumberFormat(tag, {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  });

const formatters: Localized<Intl.NumberFormat> = {
  en: format("en-IE"),
  nl: format("nl-NL"),
};

/** "€4,900" in English, "€ 4.900" in Dutch. */
export function euro(amount: number, locale: Locale = DEFAULT_LOCALE): string {
  return formatters[locale].format(amount);
}

export const VAT_NOTE = "excl. VAT";

const VAT_NOTES: Localized<string> = { en: VAT_NOTE, nl: "excl. btw" };

export function vatNote(locale: Locale = DEFAULT_LOCALE): string {
  return VAT_NOTES[locale];
}
