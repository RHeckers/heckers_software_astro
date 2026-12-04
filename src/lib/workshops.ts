/**
 * The workshop catalogue. Text only: the home page carousel and the
 * workshops service page pair each entry with their own images.
 *
 * `id` doubles as the anchor on /services/workshops, so a link from the
 * home page lands on the matching workshop. The order here is the order
 * everywhere: the AI delivery workshop leads because it teaches the way
 * our forward-deployed team works; the rest follow from the AI feature
 * down to the foundation it needs.
 *
 * `WORKSHOPS` and `TAILORED_WORKSHOP` are the English versions;
 * `workshops(locale)` and `tailoredWorkshop(locale)` give the catalogue
 * in another language, with the same ids and order.
 */
import { DEFAULT_LOCALE, type Locale, type Localized } from "../i18n";

export type WorkshopId =
  | "ai"
  | "ai-frontend"
  | "nx-monorepo"
  | "enterprise-angular";

export interface Workshop {
  id: WorkshopId;
  title: string;
  tag: string;
  /** Who this workshop is for, in one sentence. */
  description: string;
  bullets: string[];
  /** What the team leaves with. */
  outcome: string;
}

export const WORKSHOPS: readonly Workshop[] = [
  {
    id: "ai",
    title: "AI-Native Development: From Autocomplete to Automation",
    tag: "AI • Delivery",
    description:
      "Agents that pick up a ticket, write the code and the tests, and open a pull request for a person to review. I show how to set up the agents, how to keep quality up, and how to automate the chain from ticket to pull request.",
    bullets: [
      "Where your team stands today and what is realistic next: from suggestions in the editor to agents that finish whole tasks while a person checks the result",
      "Setting up coding agents such as Claude Code or Copilot so they know your codebase: the project structure, your conventions, and how to build and test",
      "Instructions and reusable skills committed to the repository, so the whole team gets the same results, not only the early adopters",
      "Handing the routine work to agents: tests, migrations, refactors, dependency upgrades and documentation, running in the background while people do the thinking",
      "Automating the chain: an agent takes a ticket, makes the change, runs the tests and opens a pull request that is ready for review",
      "Keeping quality up: a review checklist for AI-written code, which decisions the agent may take and which stay with a person",
    ],
    outcome:
      "Agent instructions and skills committed to your repository, a review checklist for AI-written pull requests, one routine job (tests, upgrades or documentation) running automated, and a plan for which parts of your delivery to automate next.",
  },
  {
    id: "ai-frontend",
    title: "Building AI-Driven Front-End Systems",
    tag: "AI • Angular",
    description:
      "You build three things: a dashboard that answers questions about your data, a chat that replies with real components instead of text, and a single message that runs a multi-step task.",
    bullets: [
      "AI-driven dashboards: a user asks a question in plain language and gets the right chart, table or filter, built from your own data",
      "Chats that answer with components: the model picks a table, a chart, a form or an approve button from your own component library and the application renders it",
      "One message, many steps: a request such as moving all open invoices for a customer to next month becomes a chain of API calls, with each step shown and confirmed before anything changes",
      "The plumbing in Angular: streaming answers, long-running tasks, partial results, cancellation and retries, with signals instead of a tangle of subscriptions",
      "Where the model runs: in the browser, on your backend or in a separate service, and what each means for security, cost and speed",
      "Keeping it safe and testable: what the model may and may not do, how to test features that do not give the same answer twice, and what to show the user when it goes wrong",
    ],
    outcome:
      "One of the three features working inside your own application, the set of components the model is allowed to use, and the rules and tests for the next features written down.",
  },
  {
    id: "nx-monorepo",
    title: "Nx Monorepos That Work for You",
    tag: "Platform • Nx",
    description:
      "A deep dive into the architecture of a monorepo that stays healthy, shares more code, ships faster and lets fewer bugs reach production.",
    bullets: [
      "Workspace architecture: how to split apps and libraries by domain and type, and a folder structure a new developer understands on day one",
      "Module boundaries the build enforces: tags and lint rules that stop the wrong imports before they are merged",
      "Bringing existing projects into the workspace in stages, without stopping releases while you do it",
      "Getting the most out of Nx Cloud: remote caching, distributed task execution and flaky-test detection, so CI only runs what changed",
      "Keeping the monorepo from degrading: the metrics to watch, the checks that run on every pull request, and the rules that keep structure from drifting",
      "Code sharing that pays off: shared libraries with clear owners and public APIs, so one fix lands everywhere and fewer bugs make it to production",
    ],
    outcome:
      "A target architecture for your workspace, module boundary rules and tags applied to it, a CI setup that only builds and tests what changed, and a staged plan for the projects that are not in the workspace yet.",
  },
  {
    id: "enterprise-angular",
    title: "Enterprise Angular Architecture",
    tag: "Architecture • Angular",
    description:
      "For teams whose Angular app has grown faster than its structure, and who are about to build AI features on top of it. I find where it hurts, including the places you have stopped noticing, and show the way out.",
    bullets: [
      "Every change breaks something else: bringing dependency rules to a grown codebase",
      "State scattered everywhere, and the bugs nobody can reproduce",
      "The app feels slow but nothing looks wrong: finding the real cause",
      "Signals, standalone and zoneless adopted in place, with no big-bang rewrite",
      "Shared components that get used instead of copied: what belongs in the library and what does not",
      "Tests that pass while production breaks: what to test at which level",
      "Your own codebase, reviewed together: the problems you have stopped seeing",
    ],
    outcome:
      "A written set of architecture rules for your app, the lint configuration that enforces them, and a prioritised list of the places in your code that break them today.",
  },
] as const;

/**
 * The workshop without a fixed topic: shaped with the client from an intake
 * call and a read of their code. Listed on the service page only; the home
 * page carousel shows the four fixed topics.
 */
export const TAILORED_WORKSHOP = {
  id: "tailored",
  title: "A workshop built around your team",
  tag: "Tailored • Your topic",
  description:
    "For teams whose problem does not fit a catalogue entry. I start from a call about what is actually slowing you down, read your codebase, and build the workshop around that: one topic from the list, a mix of several, or something nobody has written a course for yet.",
  bullets: [
    "An intake call to find the real problem, not the one in the ticket",
    "Topics combined from the catalogue or built from scratch: AI features, state, performance, testing, migrations, tooling, UI libraries, whatever your code needs",
    "Every example and exercise taken from your own repository",
    "Format chosen with you: one day, two days, or a series of half-days between sprints",
    "Decisions written down and enforced in the build, like every other workshop",
  ],
  outcome:
    "A workshop that exists only for your team, with the same deliverables as the others: written decisions, the lint rules that enforce them, and a list of the places in your code that break them today.",
} as const satisfies Omit<Workshop, "id"> & { id: "tailored" };

export type TailoredWorkshop = Omit<Workshop, "id"> & { id: "tailored" };

/** The wording of a workshop; ids and order are shared by every language. */
type WorkshopCopy = Omit<Workshop, "id">;

const TRANSLATIONS: Partial<
  Localized<Record<WorkshopId | "tailored", WorkshopCopy>>
> = {
  nl: {
    ai: {
      title: "AI-native development: van autocomplete naar automatisering",
      tag: "AI • Delivery",
      description:
        "Agents die een ticket oppakken, de code en de tests schrijven en een pull request openen die een mens reviewt. Ik laat zien hoe je de agents inricht, hoe je de kwaliteit hoog houdt en hoe je de keten van ticket tot pull request automatiseert.",
      bullets: [
        "Waar je team nu staat en wat een realistische volgende stap is: van suggesties in de editor naar agents die hele taken afmaken terwijl een mens het resultaat controleert",
        "Coding agents zoals Claude Code of Copilot zo inrichten dat ze je codebase kennen: de projectstructuur, je conventies en hoe je bouwt en test",
        "Instructies en herbruikbare skills die in de repository staan, zodat het hele team dezelfde resultaten krijgt en niet alleen de early adopters",
        "Het routinewerk overdragen aan agents: tests, migraties, refactors, dependency-upgrades en documentatie, op de achtergrond terwijl mensen het denkwerk doen",
        "De keten automatiseren: een agent pakt een ticket, maakt de wijziging, draait de tests en opent een pull request die klaar is voor review",
        "De kwaliteit hoog houden: een reviewchecklist voor code die door AI is geschreven, welke beslissingen de agent mag nemen en welke bij een mens blijven",
      ],
      outcome:
        "Agent-instructies en skills in je repository, een reviewchecklist voor pull requests die door AI zijn geschreven, één routineklus (tests, upgrades of documentatie) die geautomatiseerd draait, en een plan voor welke delen van je delivery je daarna automatiseert.",
    },
    "ai-frontend": {
      title: "AI-gedreven front-end systemen bouwen",
      tag: "AI • Angular",
      description:
        "Je bouwt drie dingen: een dashboard dat vragen over je data beantwoordt, een chat die antwoordt met echte componenten in plaats van tekst, en één bericht dat een taak van meerdere stappen uitvoert.",
      bullets: [
        "AI-gedreven dashboards: een gebruiker stelt een vraag in gewone taal en krijgt de juiste grafiek, tabel of filter, opgebouwd uit je eigen data",
        "Chats die antwoorden met componenten: het model kiest een tabel, een grafiek, een formulier of een goedkeurknop uit je eigen componentenbibliotheek en de applicatie rendert die",
        "Eén bericht, veel stappen: een verzoek zoals alle openstaande facturen van een klant naar volgende maand verplaatsen wordt een keten van API-calls, waarbij elke stap wordt getoond en bevestigd voordat er iets verandert",
        "De techniek in Angular: streaming antwoorden, langlopende taken, tussenresultaten, annuleren en opnieuw proberen, met signals in plaats van een kluwen subscriptions",
        "Waar het model draait: in de browser, op je backend of in een aparte service, en wat elke keuze betekent voor security, kosten en snelheid",
        "Veilig en testbaar houden: wat het model wel en niet mag doen, hoe je features test die niet twee keer hetzelfde antwoord geven, en wat je de gebruiker laat zien als het misgaat",
      ],
      outcome:
        "Een van de drie features werkend in je eigen applicatie, de set componenten die het model mag gebruiken, en de regels en tests voor de volgende features op papier.",
    },
    "nx-monorepo": {
      title: "Nx-monorepo's die voor je werken",
      tag: "Platform • Nx",
      description:
        "Een deep dive in de architectuur van een monorepo die gezond blijft, meer code deelt, sneller oplevert en minder bugs in productie laat komen.",
      bullets: [
        "Workspace-architectuur: hoe je apps en libraries opsplitst per domein en type, en een mappenstructuur die een nieuwe developer op dag één begrijpt",
        "Module boundaries die de build afdwingt: tags en lintregels die verkeerde imports tegenhouden voordat ze gemerged worden",
        "Bestaande projecten in fases naar de workspace brengen, zonder dat de releases stilvallen",
        "Het meeste uit Nx Cloud halen: remote caching, distributed task execution en detectie van flaky tests, zodat CI alleen draait wat is gewijzigd",
        "Voorkomen dat de monorepo achteruitgaat: de metrics om in de gaten te houden, de checks die op elke pull request draaien en de regels die voorkomen dat de structuur verwatert",
        "Code delen die iets oplevert: gedeelde libraries met duidelijke eigenaren en publieke API's, zodat één fix overal aankomt en minder bugs productie halen",
      ],
      outcome:
        "Een doelarchitectuur voor je workspace, module boundary-regels en tags die erop zijn toegepast, een CI-opzet die alleen bouwt en test wat is gewijzigd, en een gefaseerd plan voor de projecten die nog niet in de workspace zitten.",
    },
    "enterprise-angular": {
      title: "Enterprise Angular-architectuur",
      tag: "Architectuur • Angular",
      description:
        "Voor teams van wie de Angular-app sneller is gegroeid dan de structuur, en die er AI-features bovenop gaan bouwen. Ik zoek waar het pijn doet, ook op de plekken die je niet meer opvallen, en laat de weg eruit zien.",
      bullets: [
        "Elke wijziging maakt iets anders stuk: dependency-regels invoeren in een gegroeide codebase",
        "State die overal verspreid staat, en de bugs die niemand kan reproduceren",
        "De app voelt traag maar niets lijkt mis: de echte oorzaak vinden",
        "Signals, standalone en zoneless stap voor stap invoeren, zonder big-bang rewrite",
        "Gedeelde componenten die gebruikt worden in plaats van gekopieerd: wat in de library hoort en wat niet",
        "Tests die slagen terwijl productie stukgaat: wat je op welk niveau test",
        "Je eigen codebase, samen gereviewd: de problemen die je niet meer ziet",
      ],
      outcome:
        "Een uitgeschreven set architectuurregels voor je app, de lintconfiguratie die ze afdwingt, en een geprioriteerde lijst van de plekken in je code die ze vandaag overtreden.",
    },
    tailored: {
      title: "Een workshop op maat voor je team",
      tag: "Op maat • Jouw onderwerp",
      description:
        "Voor teams van wie het probleem niet in een catalogus past. Ik begin met een gesprek over wat jullie echt vertraagt, lees je codebase en bouw de workshop daaromheen: één onderwerp uit de lijst, een mix van meerdere, of iets waar nog niemand een cursus voor heeft geschreven.",
      bullets: [
        "Een intakegesprek om het echte probleem te vinden, niet het probleem uit het ticket",
        "Onderwerpen gecombineerd uit de catalogus of vanaf nul opgebouwd: AI-features, state, performance, testen, migraties, tooling, UI-libraries, wat je code nodig heeft",
        "Elk voorbeeld en elke oefening komt uit je eigen repository",
        "De vorm kies je samen met mij: één dag, twee dagen of een reeks halve dagen tussen sprints",
        "Beslissingen vastgelegd en afgedwongen in de build, net als bij elke andere workshop",
      ],
      outcome:
        "Een workshop die alleen voor jouw team bestaat, met dezelfde opleveringen als de andere: vastgelegde beslissingen, de lintregels die ze afdwingen en een lijst van de plekken in je code die ze vandaag overtreden.",
    },
  },
};

/** The four fixed workshops in the given language. */
export function workshops(locale: Locale = DEFAULT_LOCALE): readonly Workshop[] {
  const copy = TRANSLATIONS[locale];
  if (!copy) return WORKSHOPS;
  return WORKSHOPS.map((workshop) => ({ ...workshop, ...copy[workshop.id] }));
}

/** The tailored workshop in the given language. */
export function tailoredWorkshop(
  locale: Locale = DEFAULT_LOCALE,
): TailoredWorkshop {
  const copy = TRANSLATIONS[locale]?.tailored;
  return copy
    ? { ...copy, id: "tailored" }
    : { ...TAILORED_WORKSHOP, bullets: [...TAILORED_WORKSHOP.bullets] };
}
