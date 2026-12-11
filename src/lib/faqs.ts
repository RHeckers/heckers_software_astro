/**
 * The questions and answers on the three service pages, in one place: the
 * Faq component renders them (and marks them up as FAQPage data), and
 * llms-full.txt prints them as plain text for AI crawlers. The wording
 * assumes the reader is on the service page the entry belongs to.
 *
 * `FAQS` is the English set; `faqs(locale)` gives the set in a language.
 */
import { CAPACITY_STATEMENT, capacityStatement } from "../consts";
import { DEFAULT_LOCALE, type Locale, type Localized } from "../i18n";
import { PRICING, VAT_NOTE, euro, vatNote } from "./pricing";
import type { ServiceSlug } from "./services";

export interface FaqItem {
  question: string;
  answer: string;
}

const assessmentPrice = PRICING.assessment;
const workshopPrice = PRICING.workshops;

type ServiceFaqs = Record<ServiceSlug, readonly FaqItem[]>;

export const FAQS: ServiceFaqs = {
  "forward-deployed-engineering": [
      {
        question:
          "What is a forward-deployed engineer, and why an engagement rather than hiring one?",
        answer:
          "A forward-deployed engineer is the role the AI labs and Palantir use for an engineer who goes to the customer, works inside their company and builds until the product delivers. The good ones are rare, expensive and in demand, and most companies will not find one in a six-month search. I offer the same way of working as an engagement: one senior engineer who owns the outcome, with AI as one of the tools, at a fixed price per outcome instead of a salary, with everything written into your repositories so nothing leaves in one head, and with senior engineers from my network when an assignment needs more hands. You get the outcome ownership of the role without the hiring, the payroll or the search.",
      },
      {
        question:
          "We already know what we want built. Do we still need discovery?",
        answer:
          "Not the full two weeks. I spend a few days scoping what you hand me: the integrations it touches, the people who will use it, what done looks like in production. Then you get a fixed price and a timeline. If scoping turns up something more valuable than the original ask, I tell you and let you decide.",
      },
      {
        question:
          "We do not know where AI fits in our company. Is that a problem?",
        answer:
          "That is the normal starting point, and it is what discovery is for. I sit with the people who do the work and find the steps that are slow or expensive. Some of those are AI shaped: reading documents, classifying requests, drafting answers. Many are not, and need ordinary software or an integration. I rank by return, not by technology, and I say when a model does not earn its place.",
      },
      {
        question: "Fixed price or time and materials?",
        answer:
          "Fixed price per outcome, in every option. For an outcome you hand me, a few days of scoping set the price; for work I find, the two-week discovery does. Both are short and priced separately, so you never pay for a build you have not scoped. With a Quarterly Roadmap the outcomes are planned a quarter at a time, each with its own price.",
      },
      {
        question: "Who owns the code, the models and the data?",
        answer:
          "You do, from the first commit. Everything lives in your repositories, your pipelines and your cloud account, including the prompts, evaluation sets and configuration behind any AI feature. Your data never trains anyone's model. If we part ways tomorrow, you lose nothing but me.",
      },
      {
        question: "What happens when you leave?",
        answer:
          "Your developers get a working session, not just documentation, and the decisions we made are written down with the lint rules that enforce them. After that you choose: run it yourself, keep me on call, or take the next outcome from the list together. There is no maintenance contract you did not plan for, and the workshops exist for teams that want to keep the pace on their own.",
      },
      {
        question: "How does this fit with our security and compliance teams?",
        answer:
          "I involve them in discovery, not at sign-off. Your guidelines, review process and release gates apply to me as they apply to your own developers, and that includes how any AI feature handles data. I have worked under the requirements of utilities, healthcare, defence and government. If you have no such requirements yet, I set up the sensible defaults so you are not the company that adds security after the breach.",
      },
      {
        question: "Can you work inside our existing Angular or Nx workspace?",
        answer:
          "That is the most common case. I build inside your workspace, respect its module boundaries and, where they are missing, help put them in. If the codebase itself is the problem, the architecture assessment is the place to start: a fixed-scope outside read that becomes the first part of discovery.",
      },
      {
        question: "Who actually does the work?",
        answer:
          `I do: Roberto Heckers, the person you talk to first. One senior engineer who knows the whole stack, with coding agents handling the typing, keeps communication direct and the decisions consistent. ${CAPACITY_STATEMENT}`,
      },
      {
        question:
          "We are a startup with an idea and no developers yet. Is that too early?",
        answer:
          "No. That is the moment where the most money is saved or wasted. Discovery cuts the idea down to a first version real users can try, and I set up the repositories, pipeline and cloud account in your name from day one, so whoever you hire later walks into a working project instead of a supplier's black box.",
      },
  ],
  "architecture-assessment": [
      {
        question: "We already have senior developers. Why an outside look?",
        answer:
          "Because they built it, and nobody can proofread their own writing. Your seniors know the history behind every decision, which is exactly what makes the decision invisible. An outside reader has no history, only the code and the cost. The best assessments I have done were for teams with strong seniors: the report gave them the mandate to fix what they already suspected.",
      },
      {
        question: "Will this disrupt the team?",
        answer:
          "I need read access to the repository, a kickoff session, and about an hour per interviewed person. In total, three to five hours of your team's time across the whole assessment, plus the roadmap session at the end. No feature freeze, no branch I block.",
      },
      {
        question:
          "Our codebase is not on Nx, or runs an older Angular version.",
        answer:
          "That is common and not a problem. I assess plain Angular workspaces as often as Nx ones, and older versions usually make the upgrade path one of the most valuable parts of the report.",
      },
      {
        question: "Is this a way to sell us the execution tier?",
        answer:
          "No. The roadmap is written so your own team can run it, and most teams do. Roadmap + Implementation, where I implement the agreed priority fixes myself, exists for teams who have no capacity to do it themselves, not as the intended next step.",
      },
      {
        question: "What about confidentiality?",
        answer:
          "I sign your NDA before I see a line of code. Access is revoked at the end, and the report is yours alone.",
      },
      {
        question: "What does it cost?",
        answer: `The Architecture Scan is ${euro(assessmentPrice.minimum)} and the Architecture Roadmap is ${euro(assessmentPrice.standard)}, both fixed and ${VAT_NOTE}. The Scan covers one app or one agreed section of a monorepo; the Roadmap covers a whole workspace of up to roughly fifty projects. Larger workspaces get a fixed quote after a thirty-minute call. Either way you know the number before I start, and it does not change during the assessment. Implementation is quoted after the Roadmap, when the size of the work is known.`,
      },
  ],
  "workshops": [
      {
        question: "Our developers are senior. Is this too basic for them?",
        answer:
          "The workshops are for teams that already ship Angular in production; that is the assumption behind every exercise. Senior teams get the most out of them, because the work happens on their own code and the discussion is about their own decisions, not about the basics.",
      },
      {
        question: "On site or remote?",
        answer:
          "Both work. On site is better for the whole-team discussions, remote is easier to schedule across locations. For two-day workshops I prefer on site for at least one of the days.",
      },
      {
        question: "How many people?",
        answer: `As many as you have. Twelve seats are included in the Workshop Day and the Two-Day Workshop; each extra seat is ${euro(workshopPrice.extraSeatPerDay)} per workshop day, ${VAT_NOTE}. Above roughly fifteen people I split the room into parallel groups, so the exercises stay hands-on and each group can work on its own part of the codebase. Bringing a whole department onto the same rules is what the Enablement Quarter is for.`,
      },
      {
        question: "Do we need to prepare anything?",
        answer:
          "Read access to the repository two weeks before, an intake call, and a room or a video link. I do the rest. Attendees should bring a laptop that can run the project.",
      },
      {
        question: "Can we combine topics?",
        answer:
          "Yes, and most two-day workshops do. AI-Native Development and Building AI-Driven Front-End Systems are the most common pair; so are the Nx and Enterprise Angular Architecture workshops. I will say honestly what fits in the time.",
      },
      {
        question: "Which language?",
        answer:
          "English or Dutch, whichever the team prefers. The material is in English.",
      },
  ],
};

const FAQS_NL: ServiceFaqs = {
  "forward-deployed-engineering": [
    {
      question:
        "Wat is een forward-deployed engineer, en waarom een opdracht in plaats van er een aannemen?",
      answer:
        "Een forward-deployed engineer is de rol die de AI-labs en Palantir gebruiken voor een engineer die naar de klant gaat, binnen dat bedrijf werkt en bouwt tot het product oplevert wat het moet opleveren. De goede zijn schaars, duur en gewild, en de meeste bedrijven vinden er in een half jaar zoeken geen. Ik bied dezelfde manier van werken als opdracht: één senior engineer die eigenaar is van het resultaat, met AI als een van de gereedschappen, tegen een vaste prijs per resultaat in plaats van een salaris, met alles vastgelegd in jouw repositories zodat er niets in één hoofd blijft zitten, en met senior engineers uit mijn netwerk als een opdracht meer handen vraagt. Je krijgt het eigenaarschap van de rol zonder de werving, de loonlijst of de zoektocht.",
    },
    {
      question:
        "We weten al wat we gebouwd willen hebben. Is discovery dan nog nodig?",
      answer:
        "Niet de volle twee weken. Ik besteed een paar dagen aan het afbakenen van wat je me geeft: de integraties die het raakt, de mensen die het gaan gebruiken, wat klaar betekent in productie. Daarna krijg je een vaste prijs en een planning. Als bij het afbakenen iets naar boven komt dat meer waard is dan de oorspronkelijke vraag, zeg ik dat en beslis jij.",
    },
    {
      question:
        "We weten niet waar AI in ons bedrijf past. Is dat een probleem?",
      answer:
        "Dat is het normale beginpunt, en daar is discovery voor. Ik ga zitten bij de mensen die het werk doen en zoek de stappen die traag of duur zijn. Een deel daarvan is werk voor AI: documenten lezen, verzoeken classificeren, antwoorden voorbereiden. Veel andere niet, die vragen gewone software of een integratie. Ik rangschik op rendement, niet op technologie, en ik zeg het als een model niets toevoegt.",
    },
    {
      question: "Vaste prijs of uurtje-factuurtje?",
      answer:
        "Vaste prijs per resultaat, in elke variant. Voor een resultaat dat je me aanreikt bepalen een paar dagen afbakenen de prijs; voor werk dat ik vind doet de discovery van twee weken dat. Beide zijn kort en worden apart geprijsd, dus je betaalt nooit voor bouwwerk dat niet is afgebakend. Bij een Quarterly Roadmap worden de resultaten per kwartaal gepland, elk met een eigen prijs.",
    },
    {
      question: "Van wie zijn de code, de modellen en de data?",
      answer:
        "Van jou, vanaf de eerste commit. Alles staat in jouw repositories, jouw pipelines en jouw cloudaccount, inclusief de prompts, evaluatiesets en configuratie achter elke AI-functie. Jouw data traint nooit andermans model. Als we morgen uit elkaar gaan, raak je niets kwijt behalve mij.",
    },
    {
      question: "Wat gebeurt er als je weggaat?",
      answer:
        "Je developers krijgen een werksessie, niet alleen documentatie, en de beslissingen die we namen staan op papier, met de lint-regels die ze afdwingen. Daarna kies jij: zelf beheren, mij op afroep houden, of samen het volgende resultaat van de lijst oppakken. Er is geen onderhoudscontract waar je niet op rekende, en de workshops zijn er voor teams die het tempo zelf willen vasthouden.",
    },
    {
      question: "Hoe past dit bij onze security- en compliance-teams?",
      answer:
        "Ik betrek ze bij de discovery, niet pas bij de goedkeuring. Jullie richtlijnen, reviewproces en release gates gelden voor mij net zoals voor jullie eigen developers, en dat geldt ook voor hoe een AI-functie met data omgaat. Ik heb gewerkt onder de eisen van energiebedrijven, zorg, defensie en overheid. Heb je zulke eisen nog niet, dan zet ik verstandige standaarden neer, zodat je niet het bedrijf wordt dat security pas na het lek toevoegt.",
    },
    {
      question: "Kun je in onze bestaande Angular- of Nx-workspace werken?",
      answer:
        "Dat is het meest voorkomende geval. Ik bouw in jullie workspace, respecteer de module boundaries en help ze aan te brengen waar ze ontbreken. Is de codebase zelf het probleem, dan is het architecture assessment de plek om te beginnen: een blik van buitenaf met een vaste scope, die het eerste deel van de discovery wordt.",
    },
    {
      question: "Wie doet het werk eigenlijk?",
      answer: `Ik: Roberto Heckers, degene die je als eerste spreekt. Eén senior engineer die de hele stack kent, met coding agents die het typewerk doen, houdt de communicatie direct en de beslissingen consistent. ${capacityStatement("nl")}`,
    },
    {
      question:
        "We zijn een startup met een idee en nog geen developers. Is dat te vroeg?",
      answer:
        "Nee. Dat is het moment waarop het meeste geld wordt bespaard of verspild. Discovery brengt het idee terug tot een eerste versie die echte gebruikers kunnen proberen, en ik zet de repositories, de pipeline en het cloudaccount vanaf dag één op jouw naam, zodat wie je later aanneemt in een werkend project stapt in plaats van in de black box van een leverancier.",
    },
  ],
  "architecture-assessment": [
    {
      question: "We hebben al senior developers. Waarom een blik van buitenaf?",
      answer:
        "Omdat zij het gebouwd hebben, en niemand kan zijn eigen tekst proeflezen. Je seniors kennen de geschiedenis achter elke beslissing, en juist daardoor zien ze de beslissing niet meer. Een lezer van buiten heeft geen geschiedenis, alleen de code en de kosten. De beste assessments die ik deed waren voor teams met sterke seniors: het rapport gaf ze het mandaat om op te lossen wat ze al vermoedden.",
    },
    {
      question: "Verstoort dit het team?",
      answer:
        "Ik heb leestoegang tot de repository nodig, een kick-off en ongeveer een uur per persoon die ik interview. In totaal drie tot vijf uur van je team over het hele assessment, plus de roadmapsessie aan het eind. Geen feature freeze, geen branch die ik blokkeer.",
    },
    {
      question:
        "Onze codebase draait niet op Nx, of op een oudere Angular-versie.",
      answer:
        "Dat komt vaak voor en is geen probleem. Ik beoordeel gewone Angular-workspaces net zo vaak als Nx-workspaces, en bij oudere versies is het upgradepad meestal een van de waardevolste onderdelen van het rapport.",
    },
    {
      question: "Is dit een manier om ons de uitvoering te verkopen?",
      answer:
        "Nee. De roadmap is zo geschreven dat je eigen team hem kan uitvoeren, en de meeste teams doen dat. Roadmap + Implementation, waarin ik de afgesproken oplossingen zelf doorvoer, is er voor teams die daar zelf geen capaciteit voor hebben, niet als de bedoelde vervolgstap.",
    },
    {
      question: "Hoe zit het met vertrouwelijkheid?",
      answer:
        "Ik teken jullie NDA voordat ik één regel code zie. De toegang wordt aan het eind ingetrokken, en het rapport is alleen van jullie.",
    },
    {
      question: "Wat kost het?",
      answer: `De Architecture Scan kost ${euro(assessmentPrice.minimum, "nl")} en de Architecture Roadmap ${euro(assessmentPrice.standard, "nl")}, beide vast en ${vatNote("nl")}. De Scan dekt één app of één afgesproken deel van een monorepo; de Roadmap dekt een hele workspace tot ongeveer vijftig projecten. Voor grotere workspaces krijg je een vaste offerte na een gesprek van dertig minuten. In beide gevallen ken je het bedrag voordat ik begin, en het verandert niet tijdens het assessment. De implementatie wordt geoffreerd na de Roadmap, als de omvang van het werk bekend is.`,
    },
  ],
  workshops: [
    {
      question: "Onze developers zijn senior. Is dit te basic voor ze?",
      answer:
        "De workshops zijn voor teams die al Angular in productie hebben; dat is de aanname achter elke oefening. Senior teams halen er het meeste uit, omdat het werk op hun eigen code gebeurt en het gesprek over hun eigen beslissingen gaat, niet over de basis.",
    },
    {
      question: "Op locatie of remote?",
      answer:
        "Beide werken. Op locatie is beter voor de gesprekken met het hele team, remote is makkelijker te plannen over meerdere locaties. Bij workshops van twee dagen heb ik het liefst minstens één dag op locatie.",
    },
    {
      question: "Hoeveel mensen?",
      answer: `Zoveel als je hebt. Twaalf plekken zitten in de Workshop Day en de Two-Day Workshop; elke extra plek kost ${euro(workshopPrice.extraSeatPerDay, "nl")} per workshopdag, ${vatNote("nl")}. Boven ongeveer vijftien mensen splits ik de groep in parallelle groepen, zodat de oefeningen hands-on blijven en elke groep aan zijn eigen deel van de codebase kan werken. Een hele afdeling op dezelfde regels krijgen is waar het Enablement Quarter voor is.`,
    },
    {
      question: "Moeten we iets voorbereiden?",
      answer:
        "Leestoegang tot de repository twee weken van tevoren, een intakegesprek en een ruimte of een videolink. De rest doe ik. Deelnemers nemen een laptop mee waarop het project draait.",
    },
    {
      question: "Kunnen we onderwerpen combineren?",
      answer:
        "Ja, en de meeste workshops van twee dagen doen dat. AI-Native Development en Building AI-Driven Front-End Systems zijn de meest gekozen combinatie; de Nx-workshop en Enterprise Angular Architecture ook. Ik zeg eerlijk wat er in de tijd past.",
    },
    {
      question: "In welke taal?",
      answer:
        "Nederlands of Engels, wat het team prettiger vindt. Het materiaal is in het Engels.",
    },
  ],
};

const BY_LOCALE: Localized<ServiceFaqs> = { en: FAQS, nl: FAQS_NL };

/** The questions and answers of every service, in the given language. */
export function faqs(locale: Locale = DEFAULT_LOCALE): ServiceFaqs {
  return BY_LOCALE[locale];
}
