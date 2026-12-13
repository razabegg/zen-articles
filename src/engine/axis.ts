/**
 * Google Axis: Google's spam and helpful-content rules as a checklist, in code. No AI is used.
 * Runs on every draft and before publishing. Critical and High findings block publishing until fixed.
 *
 * Evidence levels follow the skill: [confirmed] = Google has stated it, [patent] = described in a Google patent,
 * [hypothesis] = our own test idea.
 */
import type { ArticleDraft } from "./types";
import { complianceIssues } from "./types";
import { humanizerTells } from "./humanizer";

export type AxisLevel = "critical" | "high" | "medium" | "low";
export type AxisEvidence = "confirmed" | "patent" | "hypothesis";
export interface AxisFinding { level: AxisLevel; rule: string; evidence: AxisEvidence; detail: string; fix: string }
export interface AxisReport { ranAt: string; risk: AxisLevel | "clear"; blocking: boolean; findings: AxisFinding[]; uniqueFacts: number; totalFacts: number }

export type AxisArticle = Pick<ArticleDraft, "title" | "slug" | "intro" | "body_md" | "faqs"> & Partial<Pick<ArticleDraft, "meta_description" | "seo_title">>;
export interface AxisOther { id: string; title: string; slug: string; intro: string; body_md: string; status: string }

export const AXIS_LIMITS = {
  topicDuplicateHigh: 0.75, topicDuplicateMedium: 0.5,     // title word overlap with another guide
  contentDuplicateHigh: 0.35, contentDuplicateMedium: 0.2, // 5-word phrase overlap with another guide
  sharedSentencesHigh: 5, sharedShareHigh: 0.1,           // sentences copied from other guides
  sharedSentencesMedium: 2,
  uniqueFactsMedium: 5,                                    // facts no other guide has
  totalFactsMedium: 8,                                     // specific facts on the page at all
  publishedPerWeekHigh: 10,                                // scaled-content pace
};

const RANK: Record<AxisLevel, number> = { critical: 4, high: 3, medium: 2, low: 1 };

// ---------- text helpers ----------

const STOP = new Set("a an and are as at be by for from how in is it of on or that the this to what when where which who why with your you vs best guide guides complete ultimate 2024 2025 2026 2027 2028".split(" "));
const SYNONYMS: [RegExp, string][] = [
  [/\b(?:cost|costs|price|prices|pricing|how much)\b/g, " cost "], [/\b(?:fix|fixing|repair|repairs|repairing)\b/g, " repair "],
  [/\b(?:replace|replacing|replacement)\b/g, " replace "], [/\b(?:near me|local)\b/g, " "],
];

/** Topic words of a title, with common synonyms merged ("price" = "cost") so near-duplicates are caught. */
export function topicWords(title: string): Set<string> {
  let t = title.toLowerCase().replace(/&/g, " and ");
  for (const [re, to] of SYNONYMS) t = t.replace(re, to);
  return new Set(t.replace(/[^a-z0-9 ]/g, " ").split(/\s+/).map((w) => w.replace(/s$/, "")).filter((w) => w.length > 1 && !STOP.has(w) && !STOP.has(`${w}s`)));
}

const jaccard = (a: Set<string>, b: Set<string>) => {
  if (!a.size || !b.size) return 0;
  let n = 0;
  for (const x of a) if (b.has(x)) n++;
  return n / (a.size + b.size - n);
};

const plain = (md: string) => md.replace(/\]\([^)]*\)/g, "]").replace(/https?:\/\/\S+/g, " ").replace(/[#*>_`[\]]/g, " ").replace(/\s+/g, " ").toLowerCase();

function shingles(text: string, n = 5): Set<string> {
  const w = plain(text).replace(/[^a-z0-9$% ]/g, " ").split(/\s+/).filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i + n <= w.length; i++) out.add(w.slice(i, i + n).join(" "));
  return out;
}

/** Sentences long enough to be meaningful (10+ words), normalized for comparison. */
export function sentences(text: string): string[] {
  return plain(text).split(/(?<=[.!?])\s+/).map((s) => s.replace(/[^a-z0-9$% ]/g, " ").replace(/\s+/g, " ").trim()).filter((s) => s.split(" ").length >= 10);
}

/** Specific, checkable details: dollar amounts, dates, percentages, counts with units, deadlines, linked programs and sources. */
export function facts(md: string): Set<string> {
  const t = md.replace(/\s+/g, " ");
  const out = new Set<string>();
  const add = (re: RegExp, norm: (m: string) => string = (m) => m.toLowerCase()) => { for (const m of t.match(re) ?? []) out.add(norm(m)); };
  add(/\$\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:million|k|per (?:year|semester|month)))?/gi, (m) => m.toLowerCase().replace(/\s/g, ""));
  add(/\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.? \d{1,2}(?:, \d{4})?/gi);
  add(/\b\d{1,3}(?:\.\d+)?\s?%/g, (m) => m.replace(/\s/g, ""));
  add(/\b\d+(?:\.\d+)?\s(?:hours?|days?|weeks?|months?|years?|miles?|feet|foot|inches|sq\.? ?ft|square feet|gallons?|pounds?|lbs?|percent|degrees?|stories|rooms?|steps?)\b/gi);
  add(/\]\(\/[a-z0-9/-]+\)/g);
  add(/https:\/\/[^\s)]+/g, (m) => m.toLowerCase().replace(/[.,]$/, ""));
  return out;
}

// ---------- the audit ----------

/**
 * Audit one guide against the google-axis checklist.
 * `others` = every other non-archived guide on the site (any status), `publishedLast7Days` = guides published in the past week.
 */
export function axisAudit(a: AxisArticle, others: AxisOther[], publishedLast7Days = 0): AxisReport {
  const f: AxisFinding[] = [];
  const add = (level: AxisLevel, rule: string, evidence: AxisEvidence, detail: string, fix: string) => f.push({ level, rule, evidence, detail, fix });
  const full = `${a.title}\n${a.intro}\n${a.body_md}\n${a.faqs.map((x) => `${x.q} ${x.a}`).join("\n")}`;

  // Honesty and accuracy [confirmed]: guarantees and results claims.
  for (const msg of complianceIssues(a)) add("critical", "Promises or claims the business can't support", "confirmed", msg, "Remove the promise. Describe what is actually offered, using your verified facts.");

  // Borrowed authority [confirmed]: unsourced "studies show".
  const borrowed = full.match(/\b(?:experts|studies|research|surveys?|data) (?:agree|show|shows|suggest|suggests|say|says|found|finds)\b[^.!?\n]*/gi) ?? [];
  const unsourced = borrowed.filter((s) => !/\]\(https?:\/\//.test(s));
  if (unsourced.length) add("high", "Unsourced statistics or authority", "confirmed", `${unsourced.length} claim${unsourced.length > 1 ? "s" : ""} like "${unsourced[0].slice(0, 70).trim()}…" with no linked source.`, "Link the official source in the same sentence, or remove the claim.");
  const stats = full.match(/[^.!?\n]*\b\d{1,3}(?:\.\d+)?\s?% of (?:people|customers|homeowners|families|parents|students|americans|businesses|patients|drivers|owners)\b[^.!?\n]*/gi) ?? [];
  const bareStats = stats.filter((s) => !/\]\(https?:\/\//.test(s));
  if (bareStats.length) add("medium", "Statistic without a source", "confirmed", `"${bareStats[0].trim().slice(0, 90)}" has no linked source.`, "Link the source of the number in the same sentence, or remove it.");

  // Near-duplicate topics [confirmed: scaled content, doorway pages].
  const mine = topicWords(a.title);
  let bestTopic: { o: AxisOther; s: number } | null = null;
  for (const o of others) { const s = jaccard(mine, topicWords(o.title)); if (!bestTopic || s > bestTopic.s) bestTopic = { o, s }; }
  if (bestTopic && bestTopic.s >= AXIS_LIMITS.topicDuplicateHigh)
    add("high", "Near-duplicate topic", "confirmed", `Same topic as "${bestTopic.o.title}" (${bestTopic.o.status}, ${Math.round(bestTopic.s * 100)}% word overlap). Two pages for one search look like scaled content.`, "Update the existing guide with the new details instead, or archive one of them.");
  else if (bestTopic && bestTopic.s >= AXIS_LIMITS.topicDuplicateMedium)
    add("medium", "Overlapping topic", "confirmed", `Close to "${bestTopic.o.title}" (${Math.round(bestTopic.s * 100)}% word overlap).`, "Make sure this guide answers a clearly different question, and link the two guides to each other.");

  // Near-duplicate content [patent: duplicate detection].
  const myShingles = shingles(full);
  let bestBody: { o: AxisOther; s: number } | null = null;
  for (const o of others) { const s = jaccard(myShingles, shingles(`${o.title}\n${o.intro}\n${o.body_md}`)); if (!bestBody || s > bestBody.s) bestBody = { o, s }; }
  if (bestBody && bestBody.s >= AXIS_LIMITS.contentDuplicateHigh)
    add("high", "Near-duplicate content", "patent", `${Math.round(bestBody.s * 100)}% of its phrasing matches "${bestBody.o.title}".`, "Rewrite with this topic's own facts, or merge it into the existing guide.");
  else if (bestBody && bestBody.s >= AXIS_LIMITS.contentDuplicateMedium)
    add("medium", "Heavy phrase overlap with another guide", "patent", `${Math.round(bestBody.s * 100)}% of its phrasing matches "${bestBody.o.title}".`, "Rewrite the shared passages for this topic.");

  // Phrase repetition across pages [confirmed: scaled content abuse].
  const mySent = sentences(full);
  const otherSent = new Map<string, string>();
  for (const o of others) for (const s of sentences(`${o.intro}\n${o.body_md}`)) if (!otherSent.has(s)) otherSent.set(s, o.title);
  const shared = mySent.filter((s) => otherSent.has(s));
  const share = mySent.length ? shared.length / mySent.length : 0;
  if (shared.length >= AXIS_LIMITS.sharedSentencesHigh || (shared.length >= 3 && share >= AXIS_LIMITS.sharedShareHigh))
    add("high", "Sentences copied from other guides", "confirmed", `${shared.length} sentences also appear in other guides (e.g. in "${otherSent.get(shared[0])}").`, "Rewrite those sentences for this topic. Repeated text across pages is a scaled-content signal.");
  else if (shared.length >= AXIS_LIMITS.sharedSentencesMedium)
    add("medium", "Sentences repeated from other guides", "confirmed", `${shared.length} sentences also appear in other guides.`, "Reword them for this topic.");
  else if (shared.length === 1)
    add("low", "One sentence repeated from another guide", "confirmed", `"${shared[0].slice(0, 80)}…"`, "Reword it if it isn't a standard line.");

  // Novelty [patent]: specific facts on this page that no other guide has.
  const myFacts = facts(full);
  const otherFacts = new Set<string>();
  for (const o of others.filter((x) => x.status === "published")) for (const x of facts(`${o.intro}\n${o.body_md}`)) otherFacts.add(x);
  const unique = [...myFacts].filter((x) => !otherFacts.has(x)).length;
  if (myFacts.size < AXIS_LIMITS.totalFactsMedium)
    add("medium", "Thin on specifics", "patent", `Only ${myFacts.size} specific facts (prices, dates, timeframes, linked pages, official sources).`, "Add verified prices, timeframes, service areas and other specifics from your facts.");
  else if (unique < AXIS_LIMITS.uniqueFactsMedium)
    add("medium", "Low novelty", "patent", `Only ${unique} of its ${myFacts.size} facts appear in no other guide.`, "Add details only this guide has: its own prices, steps and local specifics.");

  // Scaled-content pace [confirmed].
  if (publishedLast7Days >= AXIS_LIMITS.publishedPerWeekHigh)
    add("high", "Publishing pace", "confirmed", `${publishedLast7Days} guides published in the last 7 days.`, "Slow down: publish fewer, more detailed guides this week.");

  // Title honesty [confirmed: quality rater guidelines — "descriptive without exaggeration"].
  if (/\b(?:ultimate|secret|you won'?t believe|insane|guaranteed|free money|best ever|#1)\b/i.test(`${a.title} ${a.seo_title ?? ""}`))
    add("medium", "Exaggerated title", "confirmed", `"${a.title}"`, "Use a plain, descriptive title.");

  // AI writing tells left after the automatic fixes [hypothesis: affects readers and quality raters, not a stated Google rule].
  const tells = humanizerTells(a);
  if (tells.length >= 4) add("medium", "Reads as AI-written", "hypothesis", tells.join("; "), "Rewrite those phrases plainly (see the Humanizer rules).");
  else if (tells.length) add("low", "A few AI-sounding phrases", "hypothesis", tells.join("; "), "Reword them when you review.");

  f.sort((x, y) => RANK[y.level] - RANK[x.level]);
  const top = f[0]?.level;
  return { ranAt: new Date().toISOString(), risk: top ?? "clear", blocking: f.some((x) => x.level === "critical" || x.level === "high"), findings: f, uniqueFacts: unique, totalFacts: myFacts.size };
}

/** The blocking findings as plain problems, for the approval and publish checks. */
export function axisProblems(r: AxisReport): string[] {
  return r.findings.filter((x) => x.level === "critical" || x.level === "high").map((x) => `Google Axis (${x.level}): ${x.rule}. ${x.detail} Fix: ${x.fix}`);
}

/** One line per finding, for emails and logs. */
export function axisSummary(r: AxisReport): string {
  if (!r.findings.length) return "clear: no Google policy risks found ✓";
  const count = (l: AxisLevel) => r.findings.filter((x) => x.level === l).length;
  return [`${r.risk.toUpperCase()} risk`, ...(["critical", "high", "medium", "low"] as AxisLevel[]).filter((l) => count(l)).map((l) => `${count(l)} ${l}`)].join(" · ");
}
