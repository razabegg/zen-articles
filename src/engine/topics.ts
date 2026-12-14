/**
 * Topics people actually search for, from Google's search suggestions (what people type), built from the site's
 * services and areas, filtered to the business's subject, classified, and checked against guides already written.
 * Pure functions apart from fetching suggestions (which the caller does).
 */
import type { Fact, SiteProfile } from "./types";
import { buyerSeeds, intentBoost, searchIntent } from "./rbseo";

export interface TopicIdea { query: string; category: string; score: number; seeds: string[] }

const YEAR = () => new Date().getFullYear();

/** The searches we ask Google to complete. Kept small: suggestions are rate-limited. */
export function seedQueries(p: SiteProfile, facts: Fact[]): string[] {
  const services = facts.filter((f) => f.kind === "service").map((f) => f.label.toLowerCase().trim()).filter(Boolean).slice(0, 6);
  const areas = facts.filter((f) => f.kind === "area").map((f) => f.label.toLowerCase().replace(/,.*$/, "").trim()).filter(Boolean).slice(0, 4);
  const subjects = services.length ? services : [p.niche.toLowerCase().trim()].filter(Boolean);
  const out: string[] = [];
  for (const s of subjects) out.push(s, `how much does ${s} cost`, `${s} cost`, `how to choose ${s}`, `${s} tips`, `signs you need ${s}`, `${s} vs`);
  for (const a of areas) for (const s of subjects.slice(0, 3)) out.push(`${s} ${a}`, `${s} cost ${a}`);
  out.push(...buyerSeeds(subjects, areas));                                         // Raza Begg SEO: warm, buyer-intent searches
  out.push(...p.extraSeeds.map((s) => s.toLowerCase().trim()).filter(Boolean));
  return [...new Set(out)].slice(0, 80);
}

/** Google's suggestion API returns ["query", ["s1", "s2", …], …]. */
export function parseSuggestions(json: unknown): string[] {
  if (!Array.isArray(json) || !Array.isArray(json[1])) return [];
  return json[1].filter((s): s is string => typeof s === "string").map((s) => s.trim().toLowerCase().replace(/\s+/g, " ")).filter(Boolean).slice(0, 10);
}

const OFF_TOPIC = /\b(near me|jobs?|careers?|salary|salaries|hiring|login|sign in|reddit|quizlet|youtube|tiktok|meme|scam|lawsuit|stock|franchise|for sale|craigslist|indeed|yelp|angi|angie'?s list|home ?advisor|thumbtack|diy kit|wholesale)\b/i;
const YEARS = /\b20\d\d\b/g;

/** Words a topic must relate to: the profile's keywords, or else its niche and service names. */
export function topicKeywords(p: SiteProfile, facts: Fact[]): string[] {
  const raw = p.keywords.length ? p.keywords : [p.niche, ...facts.filter((f) => f.kind === "service").map((f) => f.label)];
  return [...new Set(raw.flatMap((k) => k.toLowerCase().split(/[^a-z0-9]+/)).filter((w) => w.length > 3 && !STOP.has(w)))];
}

export function isRelevant(q: string, keywordList: string[], year = YEAR()): boolean {
  if (OFF_TOPIC.test(q) || q.split(" ").length < 2 || q.length > 90) return false;
  if (keywordList.length && !keywordList.some((k) => q.includes(k.replace(/s$/, "")))) return false;
  return (q.match(YEARS) ?? []).every((y) => Number(y) >= year);
}

export function classify(q: string, areas: string[] = []): string {
  if (/\b(cost|costs|price|prices|pricing|how much|cheap|affordable|estimate|quote|worth it)\b/.test(q)) return "cost";
  if (/\bvs\.?\b|\bversus\b|\bor\b.+\bbetter\b|\bbest\b|\bcompar/.test(q)) return "compare";
  if (/\b(signs?|symptoms?|problems?|broken|leak|leaking|not working|damage|emergency|warning)\b/.test(q)) return "problem";
  if (/\b(when to|how long|how often|schedule|season|timeline|before|after)\b/.test(q)) return "planning";
  if (areas.some((a) => a && q.includes(a.toLowerCase()))) return "local";
  if (/\b(how to|tips|guide|choose|steps|what is|what are|should i)\b/.test(q)) return "how_to";
  return "other";
}

const STOP = new Set("a an and are as at be by can do does for from get how i in is it me my of on or the to what which who with you your best top list near".split(" "));
export function keywords(s: string): Set<string> {
  return new Set(s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w) && !/^20\d\d$/.test(w)).map((w) => w.replace(/s$/, "")));
}
export function similarity(a: string, b: string): number {
  const A = keywords(a), B = keywords(b);
  if (!A.size || !B.size) return 0;
  let both = 0;
  for (const w of A) if (B.has(w)) both++;
  return both / (A.size + B.size - both);
}

export function isCovered(q: string, existing: { title: string; slug: string }[]): boolean {
  return existing.some((a) => similarity(q, a.title) >= 0.6 || similarity(q, a.slug.replace(/-/g, " ")) >= 0.6);
}

/**
 * Raw suggestions (per seed, in Google's order) → ranked, de-duplicated ideas:
 * earlier suggestions and ones suggested by several seeds score higher; anything already covered is skipped.
 */
export function rankIdeas(suggested: { seed: string; suggestions: string[] }[], keywordList: string[], existing: { title: string; slug: string }[], areas: string[] = [], year = YEAR()): TopicIdea[] {
  const by = new Map<string, TopicIdea>();
  for (const { seed, suggestions } of suggested) {
    suggestions.forEach((raw, i) => {
      const q = raw.replace(/\s+/g, " ").trim();
      if (!isRelevant(q, keywordList, year)) return;
      const cur = by.get(q) ?? { query: q, category: classify(q, areas), score: 0, seeds: [] };
      cur.score = Math.max(cur.score, 10 - i);
      if (!cur.seeds.includes(seed)) cur.seeds.push(seed);
      by.set(q, cur);
    });
  }
  // Score first (several seeds, warm searchers), then keep the best of each group of near-duplicates.
  for (const idea of by.values()) idea.score += (Math.min(idea.seeds.length, 3) - 1) * 3 + intentBoost(searchIntent(idea.query, areas));   // Raza Begg SEO: warm searchers first
  const out: TopicIdea[] = [];
  for (const idea of [...by.values()].sort((a, b) => b.score - a.score)) {
    if (isCovered(idea.query, existing)) continue;
    if (out.some((o) => similarity(o.query, idea.query) >= 0.6)) continue;
    out.push(idea);
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 60);
}
