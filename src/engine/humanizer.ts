/**
 * Humanizer: keeps AI-drafted guides from reading like AI.
 * Adapted from Zentaph's lib/humanizer.ts and Zenmission's docs/humanizer/SKILL.md, which come from
 * blader/humanizer (MIT, Copyright (c) 2025 Siqi Chen), built on Wikipedia's "Signs of AI writing".
 *
 * No AI is used here. This file holds:
 *   HUMANIZER_RULES   a short version of the skill, added to the existing writing/proofreading prompt (no extra AI call)
 *   humanizeArticle() safe automatic fixes in code (dashes, chatbot leftovers, "serves as" → "is", exclamation points…)
 *   humanizerTells()  what's left that a person should fix (listed on the article page and in the email)
 *
 * The goal is clearer writing that still says exactly the same thing. It never changes facts, numbers, names or
 * links, and it's not a way to hide that AI helped: every guide is still cross-checked against your verified facts.
 */
import type { ArticleDraft } from "./types";

export const HUMANIZER_MARK = "HUMANIZER (write like a person)";

export const HUMANIZER_RULES = [
  HUMANIZER_MARK,
  `Write the way an experienced, honest local expert explains things to a customer: plain words, specific details, no performance. Each sentence must add something the reader didn't already have.`,
  `Never use these patterns (the strongest AI tells):`,
  `- "Not X but Y" contrasts: "not just…but", "not only…but also", "it's not X, it's Y", "X rather than Y". State Y.`,
  `- One-line closers that repeat the point ("That's the difference.", "It all adds up."), and the same closer after several sections.`,
  `- Staged openers: "Let's dive in", "Here's what you need to know", "Here's the thing", "When it comes to", "Whether you're…or…", "In today's…". Start with the fact.`,
  `- Arguing with no one: "To be clear", "Don't get me wrong", "You might think…but".`,
  `- Forced triads: lists of three by habit. Use the number of items the facts have.`,
  `- The same sentence opening twice in a row. Vary sentence length.`,
  `- Dashes as connectors (— or a spaced –). Use a period, comma or parentheses. Ranges like 3–5 are fine.`,
  `- Stacked hedges ("could potentially", "may possibly").`,
  `- Stock AI words: delve, tapestry, testament, pivotal, crucial, meticulous, vibrant, robust, seamless, elevate, unlock, enhance, showcase, underscore, bolster, garner, intricate, interplay, navigate (figurative), landscape (abstract), game-changer, empower.`,
  `- Inflated significance: "plays a key role", "stands as a testament", "a pivotal moment", "setting the stage for", "the future looks bright".`,
  `- Shallow -ing tails: "…, ensuring success", "…, highlighting the importance", "…, fostering growth".`,
  `- Sales language: life-changing, unlock, golden opportunity, don't miss out, act fast, rest assured, second to none, top-notch.`,
  `- Borrowed authority: "experts agree", "studies show", "research shows" without a named, linked source.`,
  `- Avoiding "is/has": "serves as", "stands as", "boasts", "features" when "is" or "has" works.`,
  `- Bold on every list item; Title Case headings (use sentence case); a heading the first sentence repeats.`,
  `- Chatbot residue: "Certainly!", "Great question", "I hope this helps", "In conclusion", "In this article", "In this guide".`,
  `- Exclamation points.`,
  `Do this instead: use contractions (it's, you'll, don't); talk to the reader as "you"; swap vague encouragement for a concrete detail from the fact sheet (a price, a step, a timeframe, a place). If you don't have a detail, write a simpler sentence instead of inventing one. Keep every fact, name, number and link exactly as required by the other rules.`,
].join("\n");

// ---------- detection (code only) ----------

const TELLS: [RegExp, string][] = [
  [/\bnot (?:just|only|merely)\b[^.!?]{1,80}\bbut\b/i, "\"not just…but\" contrast"],
  [/\b(?:it'?s|this is|that'?s) not\b[^.!?]{1,50}[,;.]\s*(?:it'?s|this is|that'?s)\b/i, "\"it's not X, it's Y\" contrast"],
  [/\blet'?s (?:dive|explore|break (?:this|it) down)\b|\bhere'?s (?:what you need to know|the thing)\b|\bwithout further ado\b/i, "staged opener (\"let's dive in\", \"here's what you need to know\")"],
  [/\bwhen it comes to\b/i, "\"when it comes to\""],
  [/\bwhether you'?re\b[^.!?]{1,80}\bor\b/i, "\"whether you're…or…\""],
  [/\bin today'?s\b/i, "\"in today's…\""],
  [/\bin conclusion\b|\bin this (?:article|guide|post),? (?:we|you|i)(?:'ll| will)?\b/i, "\"in conclusion\" / \"in this guide, we'll…\""],
  [/\bcertainly!|\bgreat question\b|\bi hope this helps\b|\blet me know if\b/i, "chatbot phrasing"],
  [/\bto be clear\b|\bdon'?t get me wrong\b/i, "arguing with no one (\"to be clear\")"],
  [/\b(?:delve|delves|delving|tapestry|testament|pivotal|meticulous(?:ly)?|vibrant|bolster(?:ed|s)?|garner(?:ed|s)?|interplay|intricate|intricacies|underscore[sd]?|showcas(?:e|es|ed|ing))\b/i, "stock AI words (delve, testament, pivotal, showcase…)"],
  [/\bseamless(?:ly)?\b|\belevates?\b|\bunlock(?:s|ing)?\b|\bgame[- ]changer\b|\bempower(?:s|ing)?\b|\bnavigat(?:e|ing) the\b/i, "stock AI words (seamless, unlock, navigate the…)"],
  [/\bplays? a (?:key|crucial|vital|pivotal) role\b|\bstands? as a\b|\bsetting the stage\b|\bthe future looks bright\b/i, "inflated significance (\"plays a key role\", \"stands as\")"],
  [/,\s*(?:ensuring|highlighting|underscoring|fostering|showcasing|reflecting|cultivating|empowering)\b/i, "shallow \"…, ensuring/highlighting…\" tail"],
  [/\blife[- ]changing\b|\btop[- ]notch\b|\bgolden opportunity\b|\bdon'?t miss out\b|\bact fast\b|\brest assured\b|\bsecond to none\b/i, "sales language (life-changing, top-notch, golden opportunity…)"],
  [/\b(?:experts|studies|research) (?:agree|show|suggest|say)s?\b/i, "unsourced \"experts agree / studies show\""],
  [/\bcould potentially\b|\bmay possibly\b|\bmight possibly\b/i, "stacked hedges (\"could potentially\")"],
];

type Prose = Pick<ArticleDraft, "title" | "intro" | "body_md" | "faqs"> & Partial<Pick<ArticleDraft, "meta_description" | "seo_title">>;

/** Readable text only: Markdown link targets, URLs and code are left out so they never trigger a tell. */
function proseOf(a: Prose): string {
  const clean = (s: string) => s.replace(/`[^`]*`/g, " ").replace(/\]\([^)]*\)/g, "]").replace(/https?:\/\/\S+/g, " ");
  return [a.title, a.intro, a.body_md, a.meta_description ?? "", ...a.faqs.flatMap((f) => [f.q, f.a])].map(clean).join("\n");
}

/** The AI tells found in a guide, one label each. Empty when it reads as written by a person. */
export function humanizerTells(a: Prose): string[] {
  const text = proseOf(a);
  const found = TELLS.filter(([re]) => re.test(text)).map(([, label]) => label);
  const dashes = (text.match(/—|\s–\s|\s--\s/g) ?? []).length;
  if (dashes >= 3) found.push(`${dashes} dashes used as connectors`);
  const bangs = (text.match(/!/g) ?? []).length;
  if (bangs >= 2) found.push(`${bangs} exclamation points`);
  const titleCaseHeads = (a.body_md.match(/^#{2,3} (?:[A-Z][a-z]+ ){3,}[A-Z][a-z]+\s*$/gm) ?? []).length;
  if (titleCaseHeads >= 2) found.push(`${titleCaseHeads} Title Case headings (use sentence case)`);
  const boldItems = (a.body_md.match(/^\s*[-*] \*\*[^*]+\*\*:/gm) ?? []).length;
  if (boldItems >= 4) found.push(`${boldItems} list items with bold labels`);
  return [...new Set(found)];
}

// ---------- safe automatic fixes (code only) ----------

/** Applies `fn` to the prose of a Markdown string, leaving code, link targets and bare URLs untouched. */
function onProse(md: string, fn: (s: string) => string): string {
  const keep: string[] = [];
  const masked = md.replace(/`[^`]*`|\]\([^)]*\)|https?:\/\/\S+/g, (m) => { keep.push(m); return `\u0000${keep.length - 1}\u0000`; });
  return fn(masked).replace(/\u0000(\d+)\u0000/g, (_, i) => keep[Number(i)]);
}

const SWAPS: [RegExp, string][] = [
  [/\bserves as (an?|the)\b/g, "is $1"], [/\bServes as (an?|the)\b/g, "Is $1"],
  [/\bstands as (an?|the)\b/g, "is $1"],
  [/\bboasts\b/g, "has"],
  [/\bin order to\b/g, "to"], [/\bIn order to\b/g, "To"],
  [/\bcould potentially\b/g, "could"], [/\bmay possibly\b/g, "may"], [/\bmight possibly\b/g, "might"],
  [/\butilize(s|d)?\b/g, "use$1"], [/\butilizing\b/g, "using"],
];

/** Whole sentences that are pure chatbot or staging leftovers: removed outright. */
// Only when they stand alone (ending in . ! or :), so removing them never leaves a fragment. Mid-sentence uses are left as tells.
const DROP_SENTENCES = /(?:^|(?<=[.!?]\s))(?:Certainly!|Great question[.!]|I hope this helps[.!]|Let me know if [^.!?]*[.!?]|Let'?s dive in[.!]|Let'?s get started[.!]|Here'?s what you need to know[.:!])\s*/gi;

/** Capitalize the first letter of the line (after a list marker) once a leading sentence was removed. */
const capFirst = (s: string) => s.replace(/^(\s*(?:[-*]|\d+\.)?\s*)([a-z])/, (_, p, c) => p + c.toUpperCase());

function fixLine(s: string): string {
  if (/^\s*(?:#|\|)/.test(s)) return s.replace(/\s+—\s+|\s+–\s+|\s--\s/g, ": ");           // headings and table rows: just tidy dashes
  const dropped = s.replace(DROP_SENTENCES, "");
  let t = (dropped !== s ? capFirst(dropped) : dropped)
    .replace(/^(\s*(?:[-*]|\d+\.)?\s*)In conclusion,\s*(\w)/i, (_, p, c) => p + c.toUpperCase())
    .replace(/\s*—\s*|\s+–\s+|\s--\s/g, ", ")                                                    // connector dashes → commas (ranges like 3–5 stay)
    .replace(/,\s*([.,;:!?)])/g, "$1")
    .replace(/(\w)!(\s|$)/g, "$1.$2");                                                           // exclamation points → periods
  for (const [re, to] of SWAPS) t = t.replace(re, to);
  return t.replace(/ {2,}/g, " ");
}

/** Safe fixes in code, applied to every prose field. Facts, numbers, names and links are untouched. */
export function humanizeArticle<T extends Prose>(a: T): { fixed: T; changes: string[] } {
  const md = (s: string) => onProse(s, (p) => p.split("\n").map(fixLine).join("\n"));
  const fixed = {
    ...a,
    intro: md(a.intro),
    body_md: md(a.body_md),
    ...(typeof a.meta_description === "string" ? { meta_description: md(a.meta_description) } : {}),
    faqs: a.faqs.map((f) => ({ q: md(f.q), a: md(f.a) })),
  } as T;
  const changes: string[] = [];
  const before = proseOf(a), after = proseOf(fixed);
  const n = (re: RegExp, s: string) => (s.match(re) ?? []).length;
  const d = n(/—|\s–\s|\s--\s/g, before) - n(/—|\s–\s|\s--\s/g, after);
  if (d > 0) changes.push(`${d} dash${d > 1 ? "es" : ""} replaced with commas`);
  const b = n(/!/g, before) - n(/!/g, after);
  if (b > 0) changes.push(`${b} exclamation point${b > 1 ? "s" : ""} removed`);
  if (n(/\bserves as|\bstands as|\bboasts\b|\bin order to\b|\butiliz/gi, before) > n(/\bserves as|\bstands as|\bboasts\b|\bin order to\b|\butiliz/gi, after)) changes.push("wordy verbs simplified (\"serves as\" → \"is\", \"in order to\" → \"to\")");
  if (n(DROP_SENTENCES, before) > n(DROP_SENTENCES, after) || /in conclusion/i.test(before) && !/in conclusion/i.test(after)) changes.push("chatbot leftovers removed");
  return { fixed, changes };
}
