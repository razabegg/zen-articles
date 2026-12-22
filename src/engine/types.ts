/**
 * Shared article types and the rules every guide must meet before it can be published. Pure functions, no I/O.
 */

export interface Faq { q: string; a: string }

export interface ArticleDraft {
  slug: string; title: string; seo_title: string | null; meta_description: string | null;
  intro: string; body_md: string; faqs: Faq[]; source_urls: string[];
  /** "landing" = short conversion page for buyer searches; "guide" = fuller answer (Raza Begg SEO). */
  format?: "landing" | "guide";
}

/** One verified fact about the business. Articles may only state facts found here. */
export interface Fact { kind: "service" | "area" | "price" | "phone" | "fact" | "source"; label: string; value: string; url: string | null }

/** Who the site is for and how it should sound. Set once in Admin → Setup. */
export interface SiteProfile {
  name: string;                // business or site name
  url: string;                 // https://example.com (no trailing slash)
  niche: string;               // "roof repair", "family dentistry", "scholarship planning"
  audience: string;            // "homeowners in Dallas–Fort Worth"
  location: string;            // "Dallas, TX" or "" for national sites
  voice: string;               // extra tone notes, optional
  guidesPath: string;          // where guides live on the site: "/guides" or "/blog"
  allowedDomains: string[];    // extra sites it may link to (manufacturers, licensing boards…)
  extraSeeds: string[];        // extra searches to ask Google about
  keywords: string[];          // words a topic must relate to (defaults to the niche and services)
  ctaText: string;             // call-to-action button: "Get a free quote", "Call (214) 555-0182"
  ctaUrl: string;              // where it goes: https://…/contact, tel:+12145550182, mailto:…
}

export const EMPTY_PROFILE: SiteProfile = { name: "", url: "", niche: "", audience: "", location: "", voice: "", guidesPath: "/guides", allowedDomains: [], extraSeeds: [], keywords: [], ctaText: "", ctaUrl: "" };

export const CATEGORIES: { key: string; label: string }[] = [
  { key: "cost", label: "Cost and pricing" },
  { key: "how_to", label: "How-to and tips" },
  { key: "local", label: "Local guide" },
  { key: "compare", label: "Comparisons and choices" },
  { key: "problem", label: "Problems and warning signs" },
  { key: "planning", label: "Planning and timing" },
  { key: "other", label: "Other" },
];

export const MIN_WORDS = 900;
export const MIN_WORDS_LANDING = 450;

export const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").replace(/[_\s]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "guide";

export const wordCount = (s: string) => (s.replace(/[#*>\-[\]()`]/g, " ").match(/[A-Za-z0-9$%'’.,]+/g) ?? []).filter((w) => /[A-Za-z0-9]/.test(w)).length;

export const titleCase = (s: string) => s.replace(/\b([a-z])([a-z]*)/g, (m, a: string, b: string, i: number) => (i > 0 && /^(a|an|and|as|at|by|for|in|of|on|or|the|to|vs|with)$/.test(m) ? m : a.toUpperCase() + b));

/** Share of sentences that are repeated (padding). */
export function repetition(text: string): number {
  const s = text.toLowerCase().split(/(?<=[.!?])\s+/).map((x) => x.replace(/[^a-z0-9 ]/g, "").trim()).filter((x) => x.split(" ").length >= 6);
  if (s.length < 5) return 0;
  return 1 - new Set(s).size / s.length;
}

/** Promises and pressure tactics an honest guide never uses. One list feeds the writer prompt, the compliance check and self-correction. */
export const BANNED: [RegExp, string, string][] = [
  [/\bguarantee[sd]?\b|\b100% (?:guaranteed|success|satisfaction)\b/i, 'Remove "guarantee" language unless a written guarantee is one of your verified facts.', "guarantee, guaranteed, guarantees"],
  [/\b(?:act now|limited time|hurry|only \d+ (?:spots|left)|before it'?s too late)\b/i, "Remove fake urgency (act now, limited time, hurry).", "act now, limited time, hurry, only N spots left"],
  [/\b(?:#1|number one|best in (?:town|the city|the state|texas|america))\b/i, 'Remove "#1" or "best in…" claims unless they\'re a verified fact with a source.', '"#1", "number one", "best in town"'],
  [/\b(?:testimonial|five[- ]star review|our customers say)\b/i, "Don't invent reviews or testimonials.", "testimonials, five-star reviews, 'our customers say'"],
];

export function complianceIssues(a: Pick<ArticleDraft, "title" | "intro" | "body_md" | "faqs">): string[] {
  const text = [a.title, a.intro, a.body_md, ...a.faqs.flatMap((f) => [f.q, f.a])].join("\n");
  return BANNED.filter(([re]) => re.test(text)).map(([, msg]) => msg);
}

/** Everything that must be true before a guide can be published, in plain words. */
export function readinessProblems(a: ArticleDraft): string[] {
  const p: string[] = [];
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a.slug)) p.push("URL slug can only use lowercase letters, numbers and dashes.");
  if (a.title.trim().length < 15) p.push("Title is too short.");
  const seo = (a.seo_title ?? a.title).trim();
  if (seo.length > 65) p.push(`SEO title is ${seo.length} characters. Keep it to 65 or fewer.`);
  const md = (a.meta_description ?? "").trim();
  if (md.length < 70 || md.length > 160) p.push(`Meta description must be 70–160 characters (now ${md.length}).`);
  if (a.intro.trim().length < 80) p.push("Add a helpful introduction (at least a couple of sentences).");
  const words = wordCount(`${a.intro} ${a.body_md}`);
  const min = a.format === "landing" ? MIN_WORDS_LANDING : MIN_WORDS;
  if (words < min) p.push(`${a.format === "landing" ? "Landing page" : "Article"} is ${words} words. At least ${min} are needed so it isn't thin content.`);
  const rep = repetition(`${a.intro} ${a.body_md}`);
  if (rep > 0.2) p.push(`About ${Math.round(rep * 100)}% of the sentences are repeated. Rewrite the padding.`);
  for (const u of a.source_urls) if (!/^https:\/\/[^\s]+$/i.test(u)) p.push(`Source isn't a valid https link: ${u}`);
  if (a.faqs.length > 8) p.push("Keep FAQs to 8 or fewer.");
  for (const f of a.faqs) if (f.q.trim().length < 8 || f.a.trim().length < 20) p.push("Each FAQ needs a real question and a full answer.");
  p.push(...complianceIssues(a));
  return p;
}

/** FAQ textarea: blocks separated by a blank line, "Q: …" then "A: …". */
export function parseFaqs(text: string): Faq[] {
  return text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean).map((b) => {
    const m = b.match(/^Q:\s*([\s\S]*?)\n\s*A:\s*([\s\S]*)$/i);
    return m ? { q: m[1].trim(), a: m[2].trim().replace(/\s*\n\s*/g, " ") } : { q: b.split("\n")[0].replace(/^Q:\s*/i, "").trim(), a: "" };
  });
}
export const faqsToText = (f: Faq[]) => f.map((x) => `Q: ${x.q}\nA: ${x.a}`).join("\n\n");
