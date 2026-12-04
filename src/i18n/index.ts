/**
 * Languages of the site. English is the default and lives at the root;
 * every other language lives under its own prefix (/nl/...), with the same
 * slugs as the English pages.
 *
 * How copy is localised:
 *
 *   - A component reads its language from the URL and keeps its own copy
 *     next to its markup:
 *
 *       const { t, href } = useLocale(Astro);
 *       const copy = t({
 *         en: { title: "Results at clients" },
 *         nl: { title: "Resultaten bij klanten" },
 *       });
 *
 *   - Data in src/lib is exposed through a function that takes the locale.
 *   - Internal links go through `href("/about/")`, which adds the prefix.
 *
 * The blog and the legal pages exist in English only; links to them are
 * left without a prefix, in every language.
 */
export const LOCALES = ["en", "nl"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

/** One value per language. */
export type Localized<T> = Record<Locale, T>;

/** Shown in the language switch. */
export const LOCALE_LABELS: Localized<string> = { en: "EN", nl: "NL" };
export const LOCALE_NAMES: Localized<string> = { en: "English", nl: "Nederlands" };
/** Open Graph locale codes. */
export const OG_LOCALES: Localized<string> = { en: "en_US", nl: "nl_NL" };
/** For Intl date and number formatting. */
export const INTL_LOCALES: Localized<string> = { en: "en-GB", nl: "nl-NL" };

export function toLocale(value: string | undefined | null): Locale {
  return (LOCALES as readonly string[]).includes(value ?? "")
    ? (value as Locale)
    : DEFAULT_LOCALE;
}

/** The language a path is in: "/nl/about/" is Dutch, "/about/" English. */
export function localeOfPath(pathname: string): Locale {
  return toLocale(pathname.split("/")[1]);
}

/** A path without its language prefix: "/nl/about/" becomes "/about/". */
export function stripLocale(pathname: string): string {
  const locale = pathname.split("/")[1];
  if (locale === DEFAULT_LOCALE || !(LOCALES as readonly string[]).includes(locale)) {
    return pathname;
  }
  return pathname.slice(locale.length + 1) || "/";
}

/** Sections that exist in English only, plus files that are not pages. */
const UNPREFIXED = ["/blog", "/legal", "/og", "/fonts", "/_astro", "/api"];

export function isTranslated(pathname: string): boolean {
  const path = stripLocale(pathname);
  if (/\.[a-z0-9]+$/i.test(path)) return false;
  return !UNPREFIXED.some((base) => path === base || path.startsWith(`${base}/`));
}

/**
 * A site path in the given language: "/about/" becomes "/nl/about/" and
 * "/#contactForm" becomes "/nl/#contactForm". External links, anchors on
 * the same page and English-only sections are returned as they are.
 */
export function localePath(path: string, locale: Locale): string {
  if (!path.startsWith("/") || path.startsWith("//")) return path;
  const bare = stripLocale(path);
  if (locale === DEFAULT_LOCALE) return bare;
  const pathname = bare.split(/[?#]/)[0];
  if (!isTranslated(pathname)) return bare;
  return `/${locale}${bare}`;
}

/**
 * The language of the page being rendered, with the two helpers every
 * component needs: `t` picks the copy for that language, `href` puts a
 * site path in it.
 */
export function useLocale(astro: { url: URL }) {
  const locale = localeOfPath(astro.url.pathname);
  return {
    locale,
    t: <T,>(copy: Localized<T>): T => copy[locale],
    href: (path: string) => localePath(path, locale),
  };
}
