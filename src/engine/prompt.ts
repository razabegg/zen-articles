/**
 * Drafting and proofreading prompts, built from the site's profile and its verified facts, plus a forgiving parser
 * for the AI's answer (or a draft pasted in by hand). Pure functions. Only business facts go into prompts.
 */
import type { ArticleDraft, Fact, SiteProfile } from "./types";
import { BANNED, parseFaqs, slugify } from "./types";
import { HUMANIZER_RULES } from "./humanizer";
import { formatRules, type PageFormat } from "./rbseo";

export function factSheet(facts: Fact[]): string {
  if (!facts.length) return "- (no facts entered yet: write general, verifiable guidance only, with no prices, dates, phone numbers or claims about the business)";
  const by = (k: Fact["kind"], title: string) => {
    const list = facts.filter((f) => f.kind === k);
    return list.length ? [`${title}:`, ...list.map((f) => `- ${f.label}${f.value ? `: ${f.value}` : ""}${f.url ? ` (source: ${f.url})` : ""}`)].join("\n") : "";
  };
  return [by("service", "SERVICES"), by("area", "AREAS SERVED"), by("price", "PRICES"), by("phone", "PHONE"), by("fact", "OTHER VERIFIED FACTS"), by("source", "OFFICIAL SOURCES YOU MAY LINK")].filter(Boolean).join("\n\n");
}

export function writingRules(p: SiteProfile): string {
  const guides = p.guidesPath || "/guides";
  return `WRITING RULES (${p.name || "this site"} guides)
- Audience: ${p.audience || "people researching " + (p.niche || "this topic")}. Plain, warm English, no jargon. Address the reader as "you".${p.location ? `\n- Location: ${p.location}. Mention local details only when they come from the fact sheet.` : ""}
- Length: about 1,200 words of body text (minimum 1,000, maximum 1,500), not counting the FAQs.
- Reach that length with depth, never padding: explain the options in plain terms, walk through steps, add a short checklist, what affects the cost or the outcome, common mistakes, and when to call a professional. Use 5–8 "## " sections. Every paragraph must add something new.
- Headline: direct and specific to what people search for. Under 65 characters.
- Intro: 2–3 sentences that answer the question immediately. No throat-clearing.
- Body: short paragraphs (2–4 sentences) under descriptive "## " subheads; "### " for sub-points; "- " lists where they help scanning.
- End with a practical "## What to do next" section.
- Facts: use ONLY the facts in the FACT SHEET. Never invent prices, dates, phone numbers, statistics, awards, certifications, reviews, testimonials or guarantees. If a detail isn't in the fact sheet, describe it generally or say to ask for a quote.
- Links: link official sources from the fact sheet with [text](https://...) Markdown. Link other guides on this site with paths like [related guide](${guides}/some-guide) only if you know they exist. No competitor or directory sites.
- Never write any of these (they block publishing): ${BANNED.map(([, , say]) => say).join("; ")}. No hard sales pitch inside the body: the site adds its own call to action.${p.voice ? `\n- Voice: ${p.voice}` : ""}

${HUMANIZER_RULES}`;
}

export const OUTPUT_FORMAT = `OUTPUT FORMAT: reply with ONLY one JSON object, no commentary:
{
  "title": "...",
  "seo_title": "... (max 65 characters)",
  "meta_description": "... (70–160 characters, no quotes)",
  "intro": "...",
  "body_md": "## ...\\n\\n...",
  "faqs": [{"q": "...", "a": "..."}],
  "source_urls": ["https://..."]
}`;

export function buildDraftPrompt(topic: string, category: string, p: SiteProfile, facts: Fact[], format: PageFormat = "guide"): { system: string; user: string; combined: string } {
  const rules = format === "landing" ? writingRules(p).replace(/- Length: about 1,200 words[^\n]*\n- Reach that length[^\n]*\n/, "") : writingRules(p);
  const system = `You are a careful writer for ${p.name || "a small business website"}${p.niche ? ` (${p.niche})` : ""}. Accuracy beats completeness.\n\n${rules}\n\n${formatRules(format, p)}`;
  const user = `TOPIC: ${topic}\nCATEGORY: ${category}\n\nFACT SHEET (verified by the business):\n${factSheet(facts)}\n\n${OUTPUT_FORMAT}\n(faqs: 2–5 real questions answered only from the fact sheet; source_urls: the official links you used.)`;
  return { system, user, combined: `${system}\n\n${user}` };
}

export function buildProofreadPrompt(d: Pick<ArticleDraft, "title" | "seo_title" | "meta_description" | "intro" | "body_md" | "faqs" | "source_urls" | "format">, p: SiteProfile, facts: Fact[]) {
  const landing = d.format === "landing";
  const system = `You are the final copy editor and fact-checker for ${p.name || "this site"}'s guides. Accuracy beats completeness.

Your job:
1. PROOFREAD: fix spelling, grammar, punctuation, awkward or repeated sentences and unclear wording. Keep the plain, warm voice.
2. FACT-CHECK: compare every factual claim (prices, dates, phone numbers, service areas, numbers, credentials) with the FACT SHEET. If a claim isn't supported, rewrite it generally or remove it. NEVER add new facts, numbers, dates or links.
3. Keep the structure, headings, length (${landing ? "a concise landing page of 500–850 words: cut fluff, never pad" : "about 1,200 words; never shorten it"}), Markdown links and the "What to do next" section. Keep only https links from the fact sheet or official .gov/.edu sites.
4. Keep the SEO title to 65 characters or fewer and the meta description 70–160 characters.

${landing ? writingRules(p).replace(/- Length: about 1,200 words[^\n]*\n- Reach that length[^\n]*\n/, "") : writingRules(p)}

${formatRules(landing ? "landing" : "guide", p)}`;
  const user = `FACT SHEET (verified by the business):\n${factSheet(facts)}\n\nDRAFT TO CHECK (JSON):\n${JSON.stringify({ title: d.title, seo_title: d.seo_title, meta_description: d.meta_description, intro: d.intro, body_md: d.body_md, faqs: d.faqs, source_urls: d.source_urls })}

${OUTPUT_FORMAT.replace(/\n}$/, `,
  "changes": ["short note for each proofreading fix"],
  "removed_claims": ["each claim you removed or softened because the fact sheet doesn't support it"]
}`)}`;
  return { system, user };
}

type Parsed = Pick<ArticleDraft, "title" | "slug" | "seo_title" | "meta_description" | "intro" | "body_md" | "faqs" | "source_urls">;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const arr = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean) : []);

/** Reads the JSON format above (optionally in a ```json fence), or Markdown starting with "# Title". */
export function parseDraft(text: string): Parsed | { error: string } {
  const t = text.trim();
  if (!t) return { error: "Paste a draft first." };
  const s = t.indexOf("{"), e = t.lastIndexOf("}");
  if (s !== -1 && e > s) {
    try {
      const o = JSON.parse(t.slice(s, e + 1));
      if (o && typeof o === "object" && typeof o.title === "string") {
        const faqs = Array.isArray(o.faqs) ? o.faqs.filter((f: { q?: unknown; a?: unknown }) => typeof f?.q === "string" && typeof f?.a === "string").map((f: { q: string; a: string }) => ({ q: f.q.trim(), a: f.a.trim() })).slice(0, 8) : [];
        const title = str(o.title, 160);
        return { title, slug: slugify(title), seo_title: str(o.seo_title, 120) || null, meta_description: str(o.meta_description, 300) || null,
          intro: str(o.intro, 2000), body_md: str(o.body_md, 60000), faqs, source_urls: [...new Set(arr(o.source_urls).filter((u) => /^https:\/\//i.test(u)))].slice(0, 30) };
      }
    } catch { /* fall through to Markdown */ }
  }
  const lines = t.replace(/\r\n/g, "\n").split("\n");
  const h1 = lines.findIndex((l) => /^#\s+\S/.test(l));
  if (h1 === -1) return { error: "Couldn't read the draft. Paste the JSON from the prompt, or Markdown that starts with \"# Title\"." };
  const title = lines[h1].replace(/^#\s+/, "").trim().slice(0, 160);
  let rest = lines.slice(h1 + 1).join("\n").trim();
  let faqs: { q: string; a: string }[] = [];
  const fm = rest.match(/\n##\s+(?:FAQs?|Frequently asked questions|Common questions)[^\n]*\n([\s\S]*?)(?=\n##\s|$)/i);
  if (fm) { faqs = parseFaqs(fm[1]).filter((f) => f.a); rest = rest.replace(fm[0], "\n").trim(); }
  const paras = rest.split(/\n\s*\n/);
  const intro = paras[0] && !paras[0].startsWith("#") ? paras.shift()!.replace(/\s*\n\s*/g, " ").trim() : "";
  const links = [...rest.matchAll(/\]\((https:\/\/[^)\s]+)\)/g)].map((m) => m[1]);
  return { title, slug: slugify(title), seo_title: null, meta_description: null, intro: intro.slice(0, 2000), body_md: paras.join("\n\n").trim().slice(0, 60000), faqs: faqs.slice(0, 8), source_urls: [...new Set(links)].slice(0, 30) };
}

export function parseProofreadNotes(text: string): { changes: string[]; removed: string[] } {
  const s = text.indexOf("{"), e = text.lastIndexOf("}");
  try {
    const o = JSON.parse(text.slice(s, e + 1));
    const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean).slice(0, 30) : []);
    return { changes: list(o.changes), removed: list(o.removed_claims) };
  } catch { return { changes: [], removed: [] }; }
}
