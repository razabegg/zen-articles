/**
 * Raza Begg SEO: conversion-first SEO, AEO and GEO, in code. No AI is used.
 *
 * The framework: target warm searchers (people ready to hire or buy), answer them immediately on a short page with a
 * clear next step, and give answer engines (Google AI Overviews, ChatGPT, Perplexity) structured, quotable content and
 * off-site mentions to cite. This module classifies search intent, picks the page format, audits a page against the
 * on-page checklist, and builds an off-site share kit from a published page.
 */
import type { ArticleDraft, Fact, SiteProfile } from "./types";
import { wordCount } from "./types";

export type Intent = "warm" | "neutral" | "cold";
export type PageFormat = "landing" | "guide";

/** Strong buying signals win even in a question ("how much does X cost"). */
const STRONG = /\b(cost|costs|price|prices|pricing|quote|quotes|estimate|estimates|hire|hiring a|company|companies|contractor|contractors|best|top|vs\.?|versus|alternative|alternatives|compare|affordable|cheap|emergency|same day|24 hour|financing|for sale|book|booking|buy)\b/;
/** Weak signals (a service word) count only when the search isn't a learning question ("what is roof repair"). */
const WEAK = /\b(service|services|specialist|installer|installation|install|replacement|replace|repair|repairs|licensed|insured|warranty)\b/;
const COLD = /^(how|what|why|when|who|where|is|are|does|do|can|should|will)\b|\b(ideas|diy|meaning|definition|history|facts about|examples|pictures|images|tutorial)\b/;

/** Warm = ready to buy or hire. Cold = learning. A strong buying word beats a question opener ("how much does X cost" is warm). */
export function searchIntent(q: string, areas: string[] = []): Intent {
  const s = q.toLowerCase();
  const local = areas.some((a) => a && s.includes(a.toLowerCase().replace(/,.*$/, "").trim()));
  if (STRONG.test(s)) return "warm";
  if (COLD.test(s)) return "cold";
  if (WEAK.test(s) || local) return "warm";
  return "neutral";
}

/** Warm searches get a short conversion landing page; everything else a fuller guide. */
export const formatFor = (intent: Intent): PageFormat => (intent === "warm" ? "landing" : "guide");

/** Extra Google-suggestion seeds for warm, buyer-intent searches. */
export function buyerSeeds(services: string[], areas: string[]): string[] {
  const out: string[] = [];
  for (const s of services.slice(0, 4)) {
    out.push(`best ${s}`, `${s} company`, `${s} quote`, `affordable ${s}`, `emergency ${s}`, `${s} alternatives`);
    for (const a of areas.slice(0, 3)) out.push(`${s} company ${a}`, `best ${s} ${a}`);
  }
  return out;
}

/** Points added to a topic's score: warm searches are written first. */
export const intentBoost = (i: Intent) => (i === "warm" ? 6 : i === "neutral" ? 0 : -3);

/** Writing rules for the chosen format, added to the drafting prompt. */
export function formatRules(format: PageFormat, p: Pick<SiteProfile, "ctaText" | "name">): string {
  const cta = p.ctaText ? `"${p.ctaText}"` : "the site's call to action";
  if (format === "landing") return `PAGE FORMAT: CONVERSION LANDING PAGE (Raza Begg SEO)
- This searcher is ready to hire or buy. Be concise: 500–850 words of body text. No fluff, no history lessons, no "in today's world".
- The title must use the searcher's exact words. The intro (max 2 sentences, under 50 words) answers the query directly, using a price, area or fact from the fact sheet when there is one.
- Suggested sections ("## "): what's included or how it works · cost and what affects it (only prices from the fact sheet) · areas served (only from the fact sheet) · how to choose a provider / what to ask · FAQ-style quick answers · "## What to do next".
- The site adds ${cta} buttons at the top and bottom of the page; end the "What to do next" section by pointing the reader to that next step in one plain sentence. No pressure, no fake urgency.`;
  return `PAGE FORMAT: GUIDE (Raza Begg SEO)
- Answer first: the intro's first sentence answers the question directly. Then give depth.
- Use the searcher's words in the title and in at least one "## " heading.
- End with "## What to do next" and point the reader to ${cta} in one plain sentence.`;
}

export interface SeoFinding { level: "high" | "medium" | "low"; rule: string; detail: string; fix: string }
export interface SeoReport { format: PageFormat; intent: Intent; score: number; findings: SeoFinding[]; passed: string[] }

const STOP = new Set("a an and are as at be by can do does for from how i in is it me my of on or the to what which who with you your near best top".split(" "));
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w) && !/^20\d\d$/.test(w)).map((w) => w.replace(/s$/, ""));
const coverage = (query: string, text: string) => { const q = [...new Set(words(query))]; if (!q.length) return 1; const t = new Set(words(text)); return q.filter((w) => t.has(w)).length / q.length; };

/**
 * On-page checklist. "high" findings on a landing page (no call to action) block publishing; everything else is advice.
 */
export function seoAudit(a: Pick<ArticleDraft, "title" | "seo_title" | "meta_description" | "intro" | "body_md" | "faqs">, ctx: { topic: string; format: PageFormat; profile: Pick<SiteProfile, "ctaText" | "ctaUrl">; facts: Fact[]; otherGuides: number; areas?: string[] }): SeoReport {
  const topic = ctx.topic || a.title;
  const intent = searchIntent(topic, ctx.areas ?? ctx.facts.filter((f) => f.kind === "area").map((f) => f.label));
  const findings: SeoFinding[] = [];
  const passed: string[] = [];
  const check = (ok: boolean, pass: string, f: SeoFinding) => (ok ? passed.push(pass) : findings.push(f));
  const words = wordCount(`${a.intro} ${a.body_md}`);
  const introWords = wordCount(a.intro);
  const h2 = [...a.body_md.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1]);
  const landing = ctx.format === "landing";

  check(!!(ctx.profile.ctaText && ctx.profile.ctaUrl), "Call to action set",
    { level: landing ? "high" : "medium", rule: "No call to action", detail: "Every page needs one clear next step (call, quote, book, buy).", fix: "Add a call-to-action button text and link in Setup." });
  check(coverage(topic, a.title) >= 0.6, "Title uses the searcher's words",
    { level: "medium", rule: "Title doesn't match the search", detail: `The title covers ${Math.round(coverage(topic, a.title) * 100)}% of the words in "${topic}".`, fix: "Use the searcher's exact words in the title." });
  check(coverage(topic, a.seo_title ?? a.title) >= 0.6, "SEO title uses the searcher's words",
    { level: "medium", rule: "SEO title doesn't match the search", detail: "Search results show the SEO title; it should contain the query.", fix: "Put the main search words at the start of the SEO title." });
  check(coverage(topic, a.meta_description ?? "") >= 0.5, "Meta description matches the search",
    { level: "low", rule: "Meta description misses the search words", detail: "Google bolds matching words in the snippet.", fix: "Mention the main search words once in the meta description." });
  check(coverage(topic, a.intro) >= 0.5, "Intro answers with the searcher's words",
    { level: "medium", rule: "Intro doesn't address the search", detail: "The first lines should answer the exact query (this is what answer engines quote).", fix: "Start the intro with a direct answer that uses the search words." });
  check(introWords <= (landing ? 60 : 90) && !/^(in today|when it comes to|have you ever|are you|if you're looking|welcome)/i.test(a.intro.trim()), "Answer-first intro",
    { level: "low", rule: "Intro takes too long to answer", detail: `The intro is ${introWords} words${/^(in today|when it comes to|have you ever|are you|if you're looking|welcome)/i.test(a.intro.trim()) ? " and opens with throat-clearing" : ""}.`, fix: `Answer in ${landing ? "two sentences (under 50 words)" : "the first sentence"}.` });
  check(!landing || words <= 1000, "Concise for a buyer",
    { level: "medium", rule: "Too long for a landing page", detail: `${words} words. Buyers want the answer and the next step.`, fix: "Cut background and repetition to about 500–850 words." });
  check(h2.length >= 3 && h2.some((h) => coverage(topic, h) >= 0.34), "Headings match the search",
    { level: "low", rule: "Headings don't reflect the search", detail: `${h2.length} sections; none uses the search words.`, fix: "Use the searcher's words in at least one ## heading." });
  check(a.faqs.length >= 2, "FAQ answers for answer engines",
    { level: "medium", rule: "Too few quick answers", detail: "Answer engines quote short Q&A. FAQs also become FAQPage structured data.", fix: "Add 2–5 FAQs answered only from your facts." });
  const hasFact = ctx.facts.some((f) => f.kind === "price" || f.kind === "area") ? /\$\d/.test(a.body_md + a.intro) || ctx.facts.filter((f) => f.kind === "area").some((f) => (a.body_md + a.intro).toLowerCase().includes(f.label.toLowerCase().replace(/,.*$/, ""))) : true;
  check(intent !== "warm" || hasFact, "Uses your prices or areas",
    { level: "medium", rule: "No price or area for a buyer search", detail: "Warm searchers decide on cost and coverage.", fix: "Mention a verified price or the areas you serve." });
  check(ctx.otherGuides === 0 || /\]\(\/[a-z0-9]/.test(a.body_md), "Links to other pages on the site",
    { level: "low", rule: "No internal links", detail: "Internal links help crawlers and keep the site flat. (Built-in pages also add related guides automatically.)", fix: "Link one related guide or service page." });
  if (intent === "cold") findings.push({ level: "low", rule: "Cold search", detail: `"${topic}" is a learning search, not a buying one.`, fix: "Fine for authority; prioritise cost, service-plus-town and comparison searches for leads." });

  const weight = { high: 25, medium: 10, low: 4 } as const;
  const score = Math.max(0, 100 - findings.reduce((n, f) => n + weight[f.level], 0));
  return { format: ctx.format, intent, score, findings, passed };
}

/** A one-line summary for notifications. */
export const seoSummary = (r: SeoReport) => `${r.score}/100 (${r.format === "landing" ? "landing page" : "guide"}, ${r.intent} search)${r.findings.length ? `: ${r.findings.filter((f) => f.level !== "low").map((f) => f.rule).join("; ") || "minor tips only"}` : ""}`;

// ---------- Related pages (flat architecture, internal links) ----------

export function relatedGuides<T extends { slug: string; title: string }>(a: { slug: string; title: string }, others: T[], n = 3): T[] {
  const mine = new Set(words(a.title));
  return others.filter((o) => o.slug !== a.slug)
    .map((o) => ({ o, s: words(o.title).filter((w) => mine.has(w)).length }))
    .filter((x) => x.s > 0).sort((x, y) => y.s - x.s).slice(0, n).map((x) => x.o);
}

// ---------- Off-site share kit (GEO: get mentioned where answer engines learn) ----------

export interface ShareKit { reddit: { title: string; body: string }; x: string[]; linkedin: string; youtubeShort: { title: string; script: string; description: string }; medium: { title: string; body: string } }

const firstSentence = (s: string) => (s.match(/^[^.!?]+[.!?]/)?.[0] ?? s).trim();
const strip = (md: string) => md.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*_`>#]/g, "").trim();
const clip = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…");

/** Drafts for posting the page's answer off-site, built from the published page. Post by hand and follow each community's rules. */
export function shareKit(a: Pick<ArticleDraft, "title" | "intro" | "body_md" | "faqs">, p: Pick<SiteProfile, "name" | "location">, url: string): ShareKit {
  const answer = strip(a.intro);
  const sections = [...a.body_md.matchAll(/^##\s+(.+)$/gm)].map((m) => strip(m[1])).filter((h) => !/what to do next/i.test(h)).slice(0, 5);
  const points = sections.map((h) => {
    const after = a.body_md.split(/^##\s+/m).find((b) => b.startsWith(h)) ?? "";
    const para = after.split("\n").slice(1).join(" ").trim();
    return { h, line: clip(firstSentence(strip(para)), 200) };
  }).filter((x) => x.line);
  const faqs = a.faqs.slice(0, 3);
  const who = p.name || "our team";
  const tweets = [
    clip(`${a.title}${p.location ? ` (${p.location})` : ""}: the short answer 🧵\n\n${firstSentence(answer)}`, 270),
    ...points.slice(0, 4).map((x, i) => clip(`${i + 2}/ ${x.h}: ${x.line}`, 270)),
    clip(`Full answer, with FAQs and sources: ${url}`, 270),
  ];
  return {
    reddit: {
      title: clip(a.title, 280),
      body: [answer, "", ...points.map((x) => `**${x.h}**: ${x.line}`), "", ...faqs.map((f) => `**${f.q}** ${f.a}`), "", `Disclosure: I'm with ${who}. Longer version with sources here if it helps: ${url}`].join("\n"),
    },
    x: tweets,
    linkedin: [firstSentence(answer), "", ...points.slice(0, 4).map((x) => `→ ${x.h}: ${x.line}`), "", faqs[0] ? `Most asked: ${faqs[0].q} ${faqs[0].a}` : "", "", `Full guide: ${url}`].filter((l, i, all) => l || all[i - 1]).join("\n"),
    youtubeShort: {
      title: clip(a.title, 95),
      script: [`HOOK (0–3s): ${a.faqs[0]?.q ?? a.title}`, `ANSWER (3–15s): ${firstSentence(answer)}`, ...points.slice(0, 3).map((x, i) => `POINT ${i + 1}: ${x.line}`), `CLOSE: Full answer at ${url.replace(/^https?:\/\//, "")}`].join("\n"),
      description: `${firstSentence(answer)}\n\nFull guide: ${url}`,
    },
    medium: { title: a.title, body: `${answer}\n\n${points.map((x) => `## ${x.h}\n\n${x.line}`).join("\n\n")}\n\n---\nOriginally published at ${url}. (Set this as the canonical link in Medium's story settings.)` },
  };
}
