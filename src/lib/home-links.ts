import { categoryHref, type KnownBlogCategory } from "./categories";
import { getSortedPosts, postHref, postsInCategory } from "./blog";
import { DEFAULT_LOCALE, type Locale } from "../i18n";

export interface HomeLinkTarget {
  category: KnownBlogCategory;
  /** Human wording for the anchor text, e.g. "Nx monorepo". */
  topic: string;
}

export interface HomeLink {
  href: string;
  label: string;
}

/**
 * Which blog category each homepage section points to.
 *
 * Change the category here and the section link resolves itself at build
 * time: more than one post → category page, exactly one → that post,
 * none → no link is rendered. `topic` is only used for the anchor text.
 */
export const HOME_CATEGORY_LINKS = {
  codeAnalysis: { category: "Architecture", topic: "architecture" },
  workshops: {
    ai: { category: "AI", topic: "AI" },
    "ai-frontend": { category: "AI", topic: "AI" },
    "nx-monorepo": { category: "Nx", topic: "Nx monorepo" },
    "enterprise-angular": { category: "Angular", topic: "Angular" },
  },
} as const satisfies {
  codeAnalysis: HomeLinkTarget;
  workshops: Record<string, HomeLinkTarget>;
};

/**
 * Resolve a section target to a concrete link, or null when the category has
 * no posts yet (in which case the section renders no link).
 */
/** Topics whose name differs in Dutch; the others are the same word. */
const TOPICS_NL: Record<string, string> = { architecture: "architectuur" };

/** The articles themselves are in English, whatever the page's language. */
function linkLabel(topic: string, many: boolean, locale: Locale): string {
  if (locale === "nl") {
    const subject = TOPICS_NL[topic] ?? topic;
    return many
      ? `Lees mijn artikelen over ${subject}`
      : `Lees mijn artikel over ${subject}`;
  }
  return many ? `Read my ${topic} articles` : `Read my ${topic} article`;
}

export async function resolveHomeLink(
  target: HomeLinkTarget | undefined,
  locale: Locale = DEFAULT_LOCALE,
): Promise<HomeLink | null> {
  if (!target) return null;
  const posts = postsInCategory(await getSortedPosts(), target.category);
  if (posts.length === 0) return null;
  if (posts.length === 1) {
    return {
      href: postHref(posts[0]),
      label: linkLabel(target.topic, false, locale),
    };
  }
  return {
    href: categoryHref(target.category),
    label: linkLabel(target.topic, true, locale),
  };
}
