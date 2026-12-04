/**
 * The three services, in one place. The navbar, the home page panels, the
 * footer and the service pages' cross-links all read from here, so a slug
 * or label changes once.
 *
 * Order matters: the first entry is the main offer and leads everywhere
 * the services are listed. The other two are the ways in (an outside read
 * of the code) and the way to keep a team moving after we leave (training).
 *
 * `subject` is the option preselected in the contact form when a call to
 * action for that service is followed (see Contact.astro).
 *
 * `SERVICES` and `getService(slug)` are the English versions;
 * `services(locale)` and `getService(slug, locale)` give the wording and
 * the links in another language.
 */
import { DEFAULT_LOCALE, localePath, type Locale, type Localized } from "../i18n";

export type ServiceSlug =
  | "forward-deployed-engineering"
  | "architecture-assessment"
  | "workshops";

export interface Service {
  slug: ServiceSlug;
  href: string;
  /** Short label used in navigation. */
  navLabel: string;
  /** Sentence-case name used in running text and headings. */
  name: string;
  /** One-line summary used on cross-link cards. */
  summary: string;
  subject: "Code Review" | "Workshop" | "Development";
  /** Wording of the primary call to action for this service. */
  cta: string;
}

export const SERVICES: readonly Service[] = [
  {
    slug: "forward-deployed-engineering",
    href: "/services/forward-deployed-engineering/",
    navLabel: "Forward-Deployed Engineering",
    name: "Forward-Deployed Engineering",
    summary:
      "A senior engineer who takes an outcome off your hands and delivers it end to end: discovery, development, AI integration and deployment. AI is one of the tools, used where it earns its place. Hand over a backlog, or let me find the highest-impact work first.",
    subject: "Development",
    cta: "Book a discovery call",
  },
  {
    slug: "architecture-assessment",
    href: "/services/architecture-assessment/",
    navLabel: "Architecture Assessment",
    name: "Architecture assessment",
    summary:
      "I read your Angular or Nx codebase from the outside and hand you a ranked report and a roadmap. Fixed scope, two to three weeks. The diagnosis before any team starts building.",
    subject: "Code Review",
    cta: "Book assessment",
  },
  {
    slug: "workshops",
    href: "/services/workshops/",
    navLabel: "Workshops",
    name: "Angular and Nx workshops",
    summary:
      "Hands-on training on your own codebase: AI-native development, AI-driven front ends, Nx monorepos and enterprise Angular architecture. So your team keeps the pace after I leave.",
    subject: "Workshop",
    cta: "Book workshop",
  },
] as const;

/** The wording that differs per language; everything else is shared. */
type ServiceCopy = Pick<Service, "navLabel" | "name" | "summary" | "cta">;

const TRANSLATIONS: Partial<Localized<Record<ServiceSlug, ServiceCopy>>> = {
  nl: {
    "forward-deployed-engineering": {
      navLabel: "Forward-Deployed Engineering",
      name: "Forward-Deployed Engineering",
      summary:
        "Een senior engineer die een resultaat van je overneemt en het van begin tot eind oplevert: discovery, ontwikkeling, AI-integratie en deployment. AI is een van de gereedschappen, ingezet waar het iets toevoegt. Draag een backlog over, of laat mij eerst het werk met de meeste impact vinden.",
      cta: "Boek een kennismakingsgesprek",
    },
    "architecture-assessment": {
      navLabel: "Architecture Assessment",
      name: "Architecture assessment",
      summary:
        "Ik lees je Angular- of Nx-codebase van buitenaf en lever een geprioriteerd rapport en een roadmap. Vaste scope, twee tot drie weken. De diagnose voordat een team gaat bouwen.",
      cta: "Boek een assessment",
    },
    workshops: {
      navLabel: "Workshops",
      name: "Angular- en Nx-workshops",
      summary:
        "Hands-on training op je eigen codebase: AI-native development, AI-gedreven front-ends, Nx-monorepo's en enterprise Angular-architectuur. Zodat je team het tempo vasthoudt als ik weer weg ben.",
      cta: "Boek een workshop",
    },
  },
};

/** The services in the given language, with links in that language. */
export function services(locale: Locale = DEFAULT_LOCALE): readonly Service[] {
  if (locale === DEFAULT_LOCALE) return SERVICES;
  return SERVICES.map((service) => ({
    ...service,
    ...TRANSLATIONS[locale]?.[service.slug],
    href: localePath(service.href, locale),
  }));
}

export function getService(
  slug: ServiceSlug,
  locale: Locale = DEFAULT_LOCALE,
): Service {
  const service = services(locale).find((item) => item.slug === slug);
  if (!service) throw new Error(`Unknown service: ${slug}`);
  return service;
}
