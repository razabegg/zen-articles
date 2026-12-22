/**
 * Cross-check and self-correction, in code. No AI is used.
 * Every price, date, phone number and link in a guide is compared with the business's verified facts.
 * Anything that isn't backed is listed, and autoCorrect() takes it out (it never replaces it with a guess).
 */
import { BANNED, type ArticleDraft, type Fact, type SiteProfile } from "./types";
import type { AxisReport } from "./axis";
import type { SeoReport } from "./rbseo";

export interface CrossCheckIssue { kind: "amount" | "date" | "phone" | "link" | "guide"; text: string; detail: string }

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
type Prose = Pick<ArticleDraft, "title" | "intro" | "body_md" | "faqs">;
const allText = (a: Prose) => [a.title, a.intro, a.body_md, ...a.faqs.flatMap((f) => [f.q, f.a])].join("\n");
const factText = (facts: Fact[]) => facts.map((f) => `${f.label} ${f.value} ${f.url ?? ""}`).join("\n");

export function amounts(text: string): { raw: string; value: string }[] {
  return [...text.matchAll(/\$\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?\s*(k|thousand|million|m\b)?/gi)].map((m) => {
    let v = Number(m[1].replace(/,/g, "") + (m[2] ? `.${m[2]}` : ""));
    const unit = (m[3] ?? "").toLowerCase();
    if (unit === "k" || unit === "thousand") v *= 1000;
    if (unit === "million" || unit === "m") v *= 1_000_000;
    return { raw: m[0].trim(), value: String(Math.round(v * 100) / 100) };
  });
}

export function dates(text: string): { raw: string; key: string }[] {
  return [...text.matchAll(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b/gi)]
    .map((m) => ({ raw: m[0], key: `${MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1}-${Number(m[2])}` }));
}

/** US-style phone numbers, compared by their 10 digits. */
export function phones(text: string): { raw: string; digits: string }[] {
  return [...text.matchAll(/(?:\+?1[\s.-]?)?\(?\b(\d{3})\)?[\s.-]?(\d{3})[\s.-](\d{4})\b/g)].map((m) => ({ raw: m[0].trim(), digits: `${m[1]}${m[2]}${m[3]}` }));
}

const OFFICIAL_HOST = /(^|\.)(gov|edu|mil)$/i;
export const host = (u: string) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ""); } catch { return ""; } };

/** Problems to fix before publishing. Empty means every checkable fact is backed by the business's data. */
export function crossCheck(a: Prose & Pick<ArticleDraft, "source_urls">, facts: Fact[], profile: Pick<SiteProfile, "url" | "guidesPath" | "allowedDomains">, knownGuides: Set<string>): CrossCheckIssue[] {
  const text = allText(a);
  const sheet = factText(facts);
  const issues: CrossCheckIssue[] = [];

  const okAmounts = new Set(amounts(sheet).map((x) => x.value));
  for (const x of amounts(text)) if (!okAmounts.has(x.value)) issues.push({ kind: "amount", text: x.raw, detail: "Price or amount isn't in your verified facts. Add it to your facts, or it will be removed." });

  const okDates = new Set([...dates(sheet).map((x) => x.key), ...[...sheet.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)].map((m) => `${Number(m[2])}-${Number(m[3])}`)]);
  for (const x of dates(text)) if (!okDates.has(x.key)) issues.push({ kind: "date", text: x.raw, detail: "Date isn't in your verified facts." });

  const okPhones = new Set(phones(sheet).map((x) => x.digits));
  for (const x of phones(text)) if (!okPhones.has(x.digits)) issues.push({ kind: "phone", text: x.raw, detail: "Phone number isn't one of your verified numbers." });

  const okHosts = new Set([host(profile.url), ...facts.map((f) => host(f.url ?? "")), ...profile.allowedDomains.map((d) => d.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, ""))].filter(Boolean));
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
  return issues.filter((i) => { const k = `${i.kind}:${i.text.toLowerCase()}`; return !seen.has(k) && (seen.add(k), true); });
}

// ---------- Self-correction (removes only, never adds) ----------

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function trimTo(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max + 1).replace(/\s+\S*$/, "").replace(/[\s,;:–—-]+$/, "");
}

/**
 * Fix what the cross-check flagged by taking it out:
 * - a sentence with an unverified price, date or phone number is removed (a heading or title just loses that figure);
 * - a link to an unapproved site, or to a guide that doesn't exist, keeps its words but loses the link;
 * - unapproved source links are dropped;
 * - an SEO title over 65 characters or a meta description over 160 is trimmed at a word.
 */
export function autoCorrect<D extends Pick<ArticleDraft, "title" | "seo_title" | "meta_description" | "intro" | "body_md" | "faqs" | "source_urls">>(draft: D, issues: CrossCheckIssue[]): { fixed: D; notes: string[] } {
  const notes: string[] = [];
  const figures = issues.filter((i) => i.kind === "amount" || i.kind === "date" || i.kind === "phone").map((i) => i.text);
  const badLinks = new Set(issues.filter((i) => i.kind === "link" || i.kind === "guide").map((i) => i.text));
  const hit = (s: string) => figures.some((f) => new RegExp(`(^|[^\\w$])${escRe(f)}(?![\\w])`, "i").test(s));
  const dropToken = (s: string) => figures.reduce((t, f) => t.replace(new RegExp(`\\s*${escRe(f)}`, "gi"), ""), s).replace(/\s{2,}/g, " ").replace(/\s+([,.:;!?])/g, "$1").trim();

  // Promise and urgency wording goes, sentence by sentence (a heading that carries it goes whole).
  const bannedIn = (s: string) => BANNED.some(([re]) => re.test(s));
  const stripBanned = (text: string): string => text.split("\n").map((line) => {
    if (!bannedIn(line)) return line;
    const head = line.match(/^(\s*(?:#{1,6}\s+|[-*]\s+|\d+\.\s+|>\s*)?)(.*)$/)!;
    if (/^\s*#/.test(head[1])) { notes.push(`Removed the heading "${head[2].trim()}" (promise or urgency wording).`); return ""; }
    const kept = head[2].split(/(?<=[.!?])\s+(?=[A-Z0-9"“(*[])/).filter((s) => { if (bannedIn(s)) { notes.push(`Removed: "${s.trim().slice(0, 140)}" (promise or urgency wording).`); return false; } return true; });
    return kept.length ? head[1] + kept.join(" ") : "";
  }).join("\n");
  const prose = (text: string): string => factProse(stripBanned(text));
  const factProse = (text: string): string => text.split("\n").map((line) => {
    const l = line.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, words: string, url: string) => {
      if (badLinks.has(url)) { notes.push(`Unlinked "${words}" (${url.startsWith("/") ? "that guide isn't published" : "not an approved site"}).`); return words; }
      return m;
    });
    if (!figures.length || !hit(l)) return l;
    const head = l.match(/^(\s*(?:#{1,6}\s+|[-*]\s+|\d+\.\s+|>\s*)?)(.*)$/)!;
    if (/^\s*#/.test(head[1])) { notes.push(`Removed an unverified figure from the heading "${head[2].trim()}".`); return head[1] + dropToken(head[2]); }
    const sentences = head[2].split(/(?<=[.!?])\s+(?=[A-Z0-9"“(*[$])/);
    const kept = sentences.filter((s) => { if (hit(s)) { notes.push(`Removed: "${s.trim().slice(0, 140)}" (not in your verified facts).`); return false; } return true; });
    return kept.length ? head[1] + kept.join(" ") : "";
  }).filter((l, i, all) => !(l === "" && (all[i - 1] ?? "") === "")).join("\n").replace(/\n{3,}/g, "\n\n").trim();

  const fixed = { ...draft } as D;
  if (hit(fixed.title)) { fixed.title = dropToken(fixed.title); notes.push("Removed an unverified figure from the title."); }
  if (fixed.seo_title && hit(fixed.seo_title)) fixed.seo_title = dropToken(fixed.seo_title);
  if (fixed.meta_description && hit(fixed.meta_description)) fixed.meta_description = prose(fixed.meta_description) || dropToken(fixed.meta_description);
  fixed.intro = prose(fixed.intro);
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
