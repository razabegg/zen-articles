/**
 * Cross-check and self-correction, in code. No AI is used.
 * Every price, percentage, date, phone number, experience/warranty/customer-count claim and link in a guide, including
 * its SEO title and meta description, is compared with the business's verified facts.
 * Anything that isn't backed is listed, and autoCorrect() takes it out (it never replaces it with a guess).
 */
import type { ArticleDraft, Fact, SiteProfile } from "./types";
import type { AxisReport } from "./axis";
import type { SeoReport } from "./rbseo";

export interface CrossCheckIssue { kind: "amount" | "percent" | "date" | "phone" | "claim" | "link" | "guide"; text: string; detail: string;
  /** Set when the figure itself is verified but this sentence uses it for the wrong thing: only this sentence is removed. */
  sentence?: string }

export interface Review {
  ranAt: string; source: "autopilot" | "manual"; topic?: string;
  proofread: { ok: boolean; changes: string[]; removed: string[]; error?: string };
  issues: CrossCheckIssue[]; problems: string[];
  axis?: AxisReport;
  /** Raza Begg SEO checklist (intent, format, on-page, call to action). */
  seo?: SeoReport;
  humanizer?: { fixes: string[]; tells: string[] };
  corrections?: string[];
  /** Every check clean, including the AI proofread. */
  passed: boolean;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
type Prose = Pick<ArticleDraft, "title" | "intro" | "body_md" | "faqs"> & Partial<Pick<ArticleDraft, "seo_title" | "meta_description">>;
/** Everything a visitor or a search result can show. */
const allText = (a: Prose) => [a.title, a.seo_title ?? "", a.meta_description ?? "", a.intro, a.body_md, ...a.faqs.flatMap((f) => [f.q, f.a])].join("\n");
/** Link addresses aren't prose: digits in a URL are not prices or phone numbers. */
const withoutUrls = (s: string) => s.replace(/\]\([^)\s]*\)/g, "]").replace(/https?:\/\/[^\s)\]]+/g, " ");
const factText = (facts: Fact[]) => facts.map((f) => `${f.label} ${f.value} ${f.url ?? ""}`).join("\n");

const NUM = String.raw`(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?`;
const UNIT = String.raw`(?:\s*(k|thousand|million|m)\b)?`;
function money(whole: string, dec?: string, unit = ""): string {
  let v = Number(whole.replace(/,/g, "") + (dec ? `.${dec}` : ""));
  const u = unit.toLowerCase();
  if (u === "k" || u === "thousand") v *= 1000;
  if (u === "million" || u === "m") v *= 1_000_000;
  return String(Math.round(v * 100) / 100);
}

/** Prices: "$1,200", "$10k", "9,500 dollars", "USD 150", and both ends of "$150-300". */
export function amounts(text: string): { raw: string; value: string }[] {
  const out: { at: number; raw: string; value: string }[] = [];
  const add = (re: string) => { for (const m of text.matchAll(new RegExp(re, "gi"))) out.push({ at: m.index, raw: m[0].trim(), value: money(m[1], m[2], m[3]) }); };
  add(String.raw`\$\s?${NUM}${UNIT}`);
  add(String.raw`(?<![\d.,$])${NUM}${UNIT}\s?(?:US\s)?(?:dollars?|bucks|USD)\b`);
  add(String.raw`\bUSD\s?${NUM}${UNIT}`);
  // The second figure of a range usually drops its own dollar sign.
  for (const m of text.matchAll(new RegExp(String.raw`\$\s?${NUM}${UNIT}\s?(?:-|–|—|to)\s?${NUM}${UNIT}(?![\d%-])`, "gi")))
    if (Number(money(m[4], m[5], m[6])) >= Number(money(m[1], m[2]))) out.push({ at: m.index + 1, raw: m[0].trim(), value: money(m[4], m[5], m[6]) });
  return out.sort((x, y) => x.at - y.at).map(({ raw, value }) => ({ raw, value }));
}

export function percents(text: string): { raw: string; value: string }[] {
  return [...text.matchAll(/(?<![\d.,])(\d+(?:\.\d+)?)\s?(?:%|per ?cent\b)/gi)].map((m) => ({ raw: m[0], value: String(Number(m[1])) }));
}

const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
/** Dates by month and day: "March 15", "15 March", "3/15/2026", "2026-03-15". */
export function dates(text: string): { raw: string; key: string }[] {
  const out: { at: number; raw: string; key: string }[] = [];
  const month = (s: string) => MONTHS.indexOf(s.slice(0, 3).toLowerCase()) + 1;
  for (const m of text.matchAll(new RegExp(String.raw`\b${MONTH}\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b`, "gi"))) out.push({ at: m.index, raw: m[0], key: `${month(m[1])}-${Number(m[2])}` });
  for (const m of text.matchAll(new RegExp(String.raw`\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?${MONTH}\b(?!\.?\s+\d{1,2}\b)`, "gi"))) out.push({ at: m.index, raw: m[0], key: `${month(m[2])}-${Number(m[1])}` });
  for (const m of text.matchAll(/(?<![\d/-])(\d{1,2})([/-])(\d{1,2})\2(\d{4}|\d{2})(?![\d/-])/g)) out.push({ at: m.index, raw: m[0], key: `${Number(m[1])}-${Number(m[3])}` });
  for (const m of text.matchAll(/(?<![\d-])\d{4}-(\d{2})-(\d{2})(?![\d-])/g)) out.push({ at: m.index, raw: m[0], key: `${Number(m[1])}-${Number(m[2])}` });
  return out.sort((x, y) => x.at - y.at).map(({ raw, key }) => ({ raw, key }));
}

/** US-style phone numbers, compared by their 10 digits. */
export function phones(text: string): { raw: string; digits: string }[] {
  return [...text.matchAll(/(?:\+?1[\s.-]?)?(?:\(\d{3}\)|\b\d{3})[\s.-]?\d{3}[\s.-]?\d{4}\b/g)].map((m) => ({ raw: m[0].trim(), digits: m[0].replace(/\D/g, "").slice(-10) }));
}

/** Claims about the business that carry a number: years of experience, "since 1998", warranty length, customer counts. */
const CLAIMS: { re: RegExp; backedBy: RegExp | null }[] = [
  { re: /\b(\d{1,3})\+?[\s-]years?['’]?\s+(?:of\s+)?(?:[\w-]+\s+){0,2}(?:experience|expertise|in (?:the )?(?:business|industry|trade))\b/gi, backedBy: /experience|expertise|business|industry|trade|serving|operat|years?/i },
  { re: /\bserv(?:ing|ed)\b[^.!?\n]{0,60}?\bfor (?:over |more than |nearly |almost )?(\d{1,3})\+? years\b/gi, backedBy: /experience|business|serving|operat|years?/i },
  { re: /\b(?:since|founded in|established in|est\.?|opened in)\s+((?:19|20)\d\d)\b/gi, backedBy: null },
  { re: /\b(\d{1,3})[\s-]years?\s+(?:[\w-]+\s+){0,2}(?:warranty|warranties|guarantee)\b/gi, backedBy: /warrant|guarant/i },
  { re: /\b(\d{1,3}(?:,\d{3})+|\d{2,})\+?\s+(?:[\w-]+\s+){0,2}(?:customers|clients|homeowners|families|reviews|projects)\b/gi, backedBy: null },
];
export function unbackedClaims(text: string, facts: Fact[]): string[] {
  const lines = facts.map((f) => `${f.label} ${f.value}`);
  const has = (line: string, n: string) => [...line.replace(/(\d),(?=\d{3})/g, "$1").matchAll(/\d+/g)].some((x) => x[0] === n);
  return CLAIMS.flatMap(({ re, backedBy }) => [...text.matchAll(re)].filter((m) => {
    const n = m[1].replace(/,/g, "");
    return !lines.some((l) => has(l, n) && (!backedBy || backedBy.test(l)));
  }).map((m) => m[0]));
}

const splitSentences = (s: string) => s.split(/(?<=[.!?])\s+(?=[A-Z0-9"“(*[$])/);
const LINE_HEAD = /^(\s*(?:#{1,6}\s+|[-*]\s+|\d+\.\s+|>\s*)?)([\s\S]*)$/;   // [\s\S]: a hand-edited guide can hold "\r" line ends
const labelWords = (s: string) => new Set<string>([...s.toLowerCase().matchAll(/[a-z]{3,}/g)].map((m) => m[0].replace(/s$/, "")));

/**
 * A verified price used for a different service: "$150" is the inspection price, but the sentence says "replacement is $150".
 * Deliberately careful, because a wrong hit removes a true sentence. It only fires when the sentence names another listed
 * service or price, doesn't name the one the price belongs to, and the two are clearly comparable.
 */
export function misusedPrices(text: string, facts: Fact[]): { raw: string; sentence: string; owner: string; other: string }[] {
  const named = facts.filter((f) => f.kind === "service" || f.kind === "price").map((f) => ({ label: f.label, words: labelWords(f.label), values: new Set(amounts(`${f.label} ${f.value}`).map((x) => x.value)) })).filter((f) => f.words.size);
  const anywhere = facts.filter((f) => f.kind !== "service" && f.kind !== "price").flatMap((f) => amounts(`${f.label} ${f.value}`).map((x) => x.value));
  const out: { raw: string; sentence: string; owner: string; other: string }[] = [];
  for (const line of text.split(/\r?\n/)) for (const sentence of splitSentences(line.match(LINE_HEAD)![2])) {
    const said = labelWords(sentence);
    const says = (ws: Set<string>) => ws.size > 0 && [...ws].every((w) => said.has(w));
    for (const x of amounts(sentence)) {
      const owners = named.filter((f) => f.values.has(x.value));
      if (!owners.length || anywhere.includes(x.value)) continue;
      const other = named.find((o) => !o.values.has(x.value) && says(o.words) && owners.every((w) => {
        const own = [...w.words].filter((k) => !o.words.has(k));
        return own.length > 0 && !own.some((k) => said.has(k)) && (o.values.size > 0 || own.length < w.words.size);
      }));
      if (other) out.push({ raw: x.raw, sentence: sentence.trim(), owner: owners[0].label, other: other.label });
    }
  }
  return out;
}

const OFFICIAL_HOST = /(^|\.)(gov|edu|mil)$/i;
export const host = (u: string) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ""); } catch { return ""; } };

/** Problems to fix before publishing. Empty means every checkable fact is backed by the business's data. */
export function crossCheck(a: Prose & Pick<ArticleDraft, "source_urls">, facts: Fact[], profile: Pick<SiteProfile, "url" | "guidesPath" | "allowedDomains"> & { appUrl?: string }, knownGuides: Set<string>): CrossCheckIssue[] {
  const text = allText(a);
  const prose = withoutUrls(text);
  const sheet = factText(facts);
  const issues: CrossCheckIssue[] = [];

  const okAmounts = new Set(amounts(sheet).map((x) => x.value));
  for (const x of amounts(prose)) if (!okAmounts.has(x.value)) issues.push({ kind: "amount", text: x.raw, detail: "Price or amount isn't in your verified facts. Add it to your facts, or it will be removed." });
  for (const x of misusedPrices(prose, facts)) issues.push({ kind: "amount", text: x.raw, sentence: x.sentence, detail: `In your facts this is the price for "${x.owner}", but the sentence is about "${x.other}": ${x.sentence.slice(0, 140)}` });

  const okPercents = new Set(percents(sheet).map((x) => x.value));
  for (const x of percents(prose)) if (!okPercents.has(x.value)) issues.push({ kind: "percent", text: x.raw, detail: "Percentage isn't in your verified facts." });

  const okDates = new Set(dates(sheet).map((x) => x.key));
  for (const x of dates(prose)) if (!okDates.has(x.key)) issues.push({ kind: "date", text: x.raw, detail: "Date isn't in your verified facts." });

  const okPhones = new Set(phones(sheet).map((x) => x.digits));
  for (const x of phones(prose)) if (!okPhones.has(x.digits)) issues.push({ kind: "phone", text: x.raw, detail: "Phone number isn't one of your verified numbers." });

  for (const x of unbackedClaims(prose, facts)) issues.push({ kind: "claim", text: x, detail: "This claim about the business isn't in your verified facts." });

  const okHosts = new Set([host(profile.url), host(profile.appUrl ?? ""), ...facts.map((f) => host(f.url ?? "")), ...profile.allowedDomains.map((d) => d.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, ""))].filter(Boolean));
  const links = [...text.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)].map((m) => m[1]).concat(a.source_urls);
  for (const u of [...new Set(links)]) {
    const h = host(u);
    if (!h || !u.startsWith("https://")) { issues.push({ kind: "link", text: u, detail: "Not a valid https link." }); continue; }
    if (!okHosts.has(h) && !OFFICIAL_HOST.test(h)) issues.push({ kind: "link", text: u, detail: "Not your site, a source in your facts, an allowed domain or a .gov/.edu site." });
  }

  const base = (profile.guidesPath || "/guides").replace(/\/$/, "");
  const re = new RegExp(`\\]\\(${base.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}/([a-z0-9-]+)\\)`, "g");
  for (const m of text.matchAll(re)) if (!knownGuides.has(m[1])) issues.push({ kind: "guide", text: `${base}/${m[1]}`, detail: "Links to a guide that isn't published on this site." });

  const seen = new Set<string>();
  return issues.filter((i) => { const k = `${i.kind}:${i.text.toLowerCase()}:${i.sentence ?? ""}`; return !seen.has(k) && (seen.add(k), true); });
}

// ---------- Self-correction (removes only, never adds) ----------

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function trimTo(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max + 1).replace(/\s+\S*$/, "").replace(/[\s,;:–—-]+$/, "");
}

/**
 * Fix what the cross-check flagged by taking it out:
 * - a sentence with an unverified figure or claim is removed (a heading or title just loses that figure);
 * - a meta description left too short is topped up with sentences from the guide's own corrected introduction;
 * - a link to an unapproved site, or to a guide that doesn't exist, keeps its words but loses the link;
 * - unapproved source links are dropped;
 * - an SEO title over 65 characters or a meta description over 160 is trimmed at a word.
 */
export function autoCorrect<D extends Pick<ArticleDraft, "title" | "seo_title" | "meta_description" | "intro" | "body_md" | "faqs" | "source_urls">>(draft: D, issues: CrossCheckIssue[]): { fixed: D; notes: string[] } {
  const notes: string[] = [];
  const figureIssues = issues.filter((i) => i.kind !== "link" && i.kind !== "guide");
  // Longest first, so "$150-300" is taken out before "$150" can leave half of it behind.
  const figures = [...new Set(figureIssues.filter((i) => !i.sentence).map((i) => i.text))].sort((x, y) => y.length - x.length);
  const misused = figureIssues.filter((i) => i.sentence);
  const badLinks = new Set(issues.filter((i) => i.kind === "link" || i.kind === "guide").map((i) => i.text));
  const figureRe = (f: string, flags: string) => new RegExp(`(?<![\\w$])${escRe(f)}(?!\\w)`, flags);
  const misusedIn = (s: string) => misused.filter((i) => withoutUrls(s).includes(i.sentence!));
  const hit = (s: string) => figures.some((f) => figureRe(f, "i").test(withoutUrls(s))) || misusedIn(s).length > 0;
  /** Take the figures out of a heading or title, and any "from" or "just" left hanging at the end. */
  const dropToken = (s: string) => [...figures, ...misusedIn(s).map((i) => i.text)].reduce((t, f) => t.replace(figureRe(f, "gi"), ""), s).replace(/\s{2,}/g, " ").replace(/\s+([,.:;!?])/g, "$1").replace(/(?:[\s,:;(–—-]+(?:for|from|at|only|just|under|over|to|by|until|starting|about|around|and|or))*[\s,:;(–—-]*$/i, "").trim();

  const prose = (text: string): string => text.split(/\r?\n/).map((line) => {
    const l = line.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, words: string, url: string) => {
      if (badLinks.has(url)) { notes.push(`Unlinked "${words}" (${url.startsWith("/") ? "that guide isn't published" : "not an approved site"}).`); return words; }
      return m;
    });
    if (!hit(l)) return l;
    const head = l.match(LINE_HEAD)!;
    if (/^\s*#/.test(head[1])) { notes.push(`Removed an unverified figure from the heading "${head[2].trim()}".`); return head[1] + dropToken(head[2]); }
    const sentences = splitSentences(head[2]);
    const kept = sentences.filter((s) => { if (hit(s)) { notes.push(`Removed: "${s.trim().slice(0, 140)}" (not in your verified facts).`); return false; } return true; });
    return kept.length ? head[1] + kept.join(" ") : "";
  }).filter((l, i, all) => !(l === "" && (all[i - 1] ?? "") === "")).join("\n").replace(/\n{3,}/g, "\n\n").trim();

  const fixed = { ...draft } as D;
  if (hit(fixed.title)) { fixed.title = dropToken(fixed.title); notes.push("Removed an unverified figure from the title."); }
  if (fixed.seo_title && hit(fixed.seo_title)) {
    const t = dropToken(fixed.seo_title);
    fixed.seo_title = t.length >= 15 ? t : null;            // the page title is used instead
    notes.push("Removed an unverified figure from the SEO title.");
  }
  fixed.intro = prose(fixed.intro);
  if (fixed.meta_description && hit(fixed.meta_description)) {
    let m = prose(fixed.meta_description);
    if (m.length < 70) for (const s of splitSentences(withoutUrls(fixed.intro).replace(/[*[\]]/g, "").replace(/\s+/g, " "))) {
      if (m.length >= 70 || `${m} ${s}`.trim().length > 160) break;
      m = `${m} ${s}`.trim();
    }
    fixed.meta_description = m;
  }
  fixed.body_md = prose(fixed.body_md);
  fixed.faqs = fixed.faqs.flatMap((f) => {
    if (hit(f.q)) { notes.push(`Removed the FAQ "${f.q.slice(0, 100)}" (its question uses unverified data).`); return []; }
    const a = prose(f.a);
    if (!a) { notes.push(`Removed the FAQ "${f.q.slice(0, 100)}" (nothing verified was left in the answer).`); return []; }
    return [{ q: f.q, a }];
  });
  const before = fixed.source_urls.length;
  fixed.source_urls = fixed.source_urls.filter((u) => !badLinks.has(u));
  if (fixed.source_urls.length < before) notes.push(`Dropped ${before - fixed.source_urls.length} source link(s) that aren't approved.`);

  const seo = (fixed.seo_title ?? fixed.title).trim();
  if (seo.length > 65) { fixed.seo_title = trimTo(seo, 65); notes.push(`Shortened the SEO title to ${fixed.seo_title.length} characters.`); }
  const md = (fixed.meta_description ?? "").trim();
  if (md.length > 160) {
    const bySentence = md.split(/(?<=[.!?])\s+/).reduce((acc, s) => ((acc + " " + s).trim().length <= 160 ? (acc + " " + s).trim() : acc), "");
    fixed.meta_description = bySentence.length >= 70 ? bySentence : trimTo(md, 157).replace(/[.!?]?$/, ".");
    notes.push(`Shortened the meta description to ${fixed.meta_description.length} characters.`);
  }
  return { fixed, notes: [...new Set(notes)] };
}
