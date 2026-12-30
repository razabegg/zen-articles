import "server-only";
import { revalidatePath } from "next/cache";
import { q, tx } from "./db";
import { runAi } from "./ai";
import { getFacts, getMode, getProfile, getTargets, setSetting, getSetting } from "./settings";
import { publishEverywhere, unpublishEverywhere, type PublishResult } from "./publish";
import { buildDraftPrompt, buildProofreadPrompt, parseDraft, parseProofreadNotes } from "@/engine/prompt";
import { autoCorrect, crossCheck, type Review } from "@/engine/factcheck";
import { humanizeArticle, humanizerTells } from "@/engine/humanizer";
import { axisAudit, axisSummary, type AxisReport } from "@/engine/axis";
import { parseSuggestions, rankIdeas, seedQueries, topicKeywords, type TopicIdea } from "@/engine/topics";
import { isTransientAiError } from "@/engine/stream";
import { CATEGORIES, readinessProblems, slugify, titleCase, wordCount, type ArticleDraft, type Faq } from "@/engine/types";
import { formatFor, searchIntent, seoAudit, seoSummary, type PageFormat, type SeoReport } from "@/engine/rbseo";
import { pingIndexNow } from "./indexnow";
import { approvalHtml, approvalText, type ApprovalEmail, type Section } from "./email-html";

export interface ArticleRow extends ArticleDraft {
  id: string; category: string; status: "draft" | "published" | "archived"; review: Review | null; confirmed: boolean;
  published_at: string | null; published_to: PublishResult[]; source: string; last_error: string | null; created_at: string; updated_at: string;
}

const COLS = "id::text, slug, title, seo_title, meta_description, category, format, intro, body_md, faqs, source_urls, status, review, confirmed, published_at, published_to, source, last_error, created_at, updated_at";

export async function getArticle(idOrSlug: string): Promise<ArticleRow | null> {
  const r = /^\d+$/.test(idOrSlug) ? await q<ArticleRow>(`SELECT ${COLS} FROM za_articles WHERE id = $1`, [idOrSlug]) : await q<ArticleRow>(`SELECT ${COLS} FROM za_articles WHERE slug = $1`, [idOrSlug]);
  return r[0] ?? null;
}
export async function listArticles(status?: string, limit = 200): Promise<ArticleRow[]> {
  return status ? q<ArticleRow>(`SELECT ${COLS} FROM za_articles WHERE status = $1 ORDER BY coalesce(published_at, updated_at) DESC LIMIT $2`, [status, limit])
    : q<ArticleRow>(`SELECT ${COLS} FROM za_articles WHERE status <> 'archived' ORDER BY updated_at DESC LIMIT $1`, [limit]);
}
export const publishedSlugs = async () => new Set((await q<{ slug: string }>("SELECT slug FROM za_articles WHERE status = 'published'")).map((r) => r.slug));

/** Show a change on the public pages straight away. Outside a request (tests, scripts) there is nothing to refresh. */
function refreshPages(slug: string) {
  for (const path of ["/guides", `/guides/${slug}`, "/sitemap.xml"]) { try { revalidatePath(path); } catch { /* not in a request */ } }
}

async function logEvent(articleId: string | null, action: string, note?: string) {
  await q("INSERT INTO za_events(article_id, action, note) VALUES ($1, $2, $3)", [articleId, action, note?.slice(0, 500) ?? null]);
}
export const articleHistory = (id: string) => q<{ action: string; note: string | null; created_at: string }>("SELECT action, note, created_at FROM za_events WHERE article_id = $1 ORDER BY created_at DESC LIMIT 50", [id]);

export interface ArticleInput { title: string; slug?: string; seo_title?: string | null; meta_description?: string | null; category?: string; format?: PageFormat; intro: string; body_md: string; faqs?: Faq[]; source_urls?: string[]; confirmed?: boolean }

/** Create or update an editable article. Published articles go back to draft only through setStatus. */
export async function saveArticle(id: string | null, input: ArticleInput, source = "manual"): Promise<{ id?: string; error?: string }> {
  const title = input.title.trim();
  if (title.length < 5) return { error: "Add a title." };
  const slug = slugify(input.slug?.trim() || title);
  const category = CATEGORIES.some((c) => c.key === input.category) ? input.category! : "other";
  const format: PageFormat = input.format === "landing" ? "landing" : "guide";
  const vals = [slug, title, input.seo_title?.trim() || null, input.meta_description?.trim() || null, category, input.intro.trim(), input.body_md.trim(), JSON.stringify(input.faqs ?? []), input.source_urls ?? [], input.confirmed ?? false, format];
  try {
    if (id) {
      const cur = await getArticle(id);
      if (!cur) return { error: "Article not found." };
      await q(`UPDATE za_articles SET slug=$2, title=$3, seo_title=$4, meta_description=$5, category=$6, intro=$7, body_md=$8, faqs=$9, source_urls=$10, confirmed=$11, format=$12, updated_at=now() WHERE id=$1`, [id, ...vals]);
      await logEvent(id, "edited");
      return { id };
    }
    const r = await q<{ id: string }>(`INSERT INTO za_articles(slug, title, seo_title, meta_description, category, intro, body_md, faqs, source_urls, confirmed, format, source) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id::text`, [...vals, source]);
    await logEvent(r[0].id, "created", source);
    return { id: r[0].id };
  } catch (e) {
    if (/za_articles_slug_key|duplicate key/.test((e as Error).message)) return { error: `Another article already uses the URL "${slug}". Change the title or slug.` };
    throw e;
  }
}

/** Google Axis audit against every other guide on the site. */
export async function axisFor(a: Pick<ArticleDraft, "title" | "slug" | "intro" | "body_md" | "faqs" | "meta_description" | "seo_title">, id?: string): Promise<AxisReport> {
  const others = await q<{ id: string; title: string; slug: string; intro: string; body_md: string; status: string }>("SELECT id::text, title, slug, intro, body_md, status FROM za_articles WHERE status <> 'archived' AND ($1::bigint IS NULL OR id <> $1)", [id ?? null]);
  const week = (await q<{ n: number }>("SELECT count(*)::int AS n FROM za_articles WHERE status = 'published' AND published_at > now() - interval '7 days' AND ($1::bigint IS NULL OR id <> $1)", [id ?? null]))[0].n;
  return axisAudit(a, others, week);
}

/** Raza Begg SEO checklist for a page, against the site's call to action, facts and other guides. */
export async function seoFor(a: Pick<ArticleDraft, "title" | "seo_title" | "meta_description" | "intro" | "body_md" | "faqs" | "format">, topic: string | undefined, id?: string): Promise<SeoReport> {
  const [profile, facts] = await Promise.all([getProfile(), getFacts()]);
  const others = (await q<{ n: number }>("SELECT count(*)::int AS n FROM za_articles WHERE status = 'published' AND ($1::bigint IS NULL OR id <> $1)", [id ?? null]))[0].n;
  return seoAudit(a, { topic: topic || a.title, format: a.format ?? "guide", profile, facts, otherGuides: others });
}
const seoBlocking = (r?: SeoReport) => !!r?.findings.some((f) => f.level === "high");

export const PROOFREAD_SKIPPED = "Not enough time left for the proofread in this run.";

/** Proofread (AI) → Humanizer (code) → cross-check (code) → self-correct (code) → cross-check again. */
export async function reviewDraft<D extends Omit<ArticleDraft, "slug"> & { slug: string }>(draft: D, timeoutMs = 300_000) {
  const [profile, facts] = await Promise.all([getProfile(), getFacts()]);
  let fixed: D = draft;
  let proofread: Review["proofread"] = { ok: false, changes: [], removed: [] };
  try {
    if (timeoutMs < 45_000) throw new Error(`${PROOFREAD_SKIPPED} It runs again in the next scheduled run, or press "Proofread & check".`);
    const p = buildProofreadPrompt(draft, profile, facts);
    const out = await runAi(p.system, p.user, { maxOutputTokens: 7000, timeoutMs });
    const parsed = parseDraft(out);
    if ("error" in parsed || !parsed.body_md || parsed.body_md.length < draft.body_md.length * 0.6) throw new Error("The proofreader's answer wasn't usable; kept the original draft.");
    fixed = { ...draft, title: parsed.title || draft.title, seo_title: parsed.seo_title ?? draft.seo_title, meta_description: parsed.meta_description ?? draft.meta_description, intro: parsed.intro || draft.intro, body_md: parsed.body_md, faqs: parsed.faqs.length ? parsed.faqs : draft.faqs, source_urls: parsed.source_urls.length ? parsed.source_urls : draft.source_urls };
    proofread = { ok: true, ...parseProofreadNotes(out) };
  } catch (e) { proofread = { ok: false, changes: [], removed: [], error: (e as Error).message.slice(0, 300) }; }
  const h = humanizeArticle(fixed);
  fixed = h.fixed;
  const known = await publishedSlugs();
  let issues = crossCheck(fixed, facts, profile, known);
  const ac = autoCorrect(fixed, issues);
  if (ac.notes.length) { fixed = ac.fixed; issues = crossCheck(fixed, facts, profile, known); }
  return { fixed, proofread, issues, humanizer: { fixes: h.changes, tells: humanizerTells(fixed) }, corrections: ac.notes };
}

function makeReview(r: Awaited<ReturnType<typeof reviewDraft>>, problems: string[], axis: AxisReport, seo: SeoReport, source: Review["source"], topic?: string): Review {
  return { ranAt: new Date().toISOString(), source, ...(topic ? { topic } : {}), proofread: r.proofread, issues: r.issues, problems, axis, seo, humanizer: r.humanizer, corrections: r.corrections,
    passed: r.proofread.ok && !r.issues.length && !problems.length && !axis.blocking && !seoBlocking(seo) };
}

/** Re-run the full review on an existing draft and save the corrected text. */
export async function proofreadArticle(id: string, keep?: { source: Review["source"]; topic?: string }, timeoutMs?: number): Promise<{ error?: string; review?: Review }> {
  const a = await getArticle(id);
  if (!a) return { error: "Article not found." };
  if (a.status !== "draft") return { error: "Only drafts can be proofread. Move it back to draft first." };
  const r = await reviewDraft(a, timeoutMs);
  const axis = await axisFor(r.fixed, id);
  const topic = keep?.topic ?? a.review?.topic;
  const review = makeReview(r, readinessProblems(r.fixed), axis, await seoFor(r.fixed, topic, id), keep?.source ?? "manual", topic);
  await q(`UPDATE za_articles SET title=$2, seo_title=$3, meta_description=$4, intro=$5, body_md=$6, faqs=$7, source_urls=$8, review=$9, updated_at=now() WHERE id=$1`,
    [id, r.fixed.title, r.fixed.seo_title, r.fixed.meta_description, r.fixed.intro, r.fixed.body_md, JSON.stringify(r.fixed.faqs), r.fixed.source_urls, JSON.stringify(review)]);
  await logEvent(id, "proofread", review.passed ? "every check passed" : `${review.issues.length + review.problems.length} item(s) to check`);
  return { review };
}

/** Everything that stops a draft from being published right now. */
export async function publishBlockers(a: ArticleRow, opts: { requireConfirmed: boolean }): Promise<string[]> {
  const [profile, facts] = await Promise.all([getProfile(), getFacts()]);
  const p = [...readinessProblems(a)];
  for (const i of crossCheck(a, facts, profile, await publishedSlugs())) p.push(`Not in your verified facts (${i.kind}): ${i.text}. ${i.detail}`);
  const axis = await axisFor(a, a.id);
  for (const f of axis.findings) if (f.level === "critical" || f.level === "high") p.push(`Google Axis (${f.level}): ${f.rule}. ${f.detail} Fix: ${f.fix}`);
  for (const f of (await seoFor(a, a.review?.topic, a.id)).findings) if (f.level === "high") p.push(`Raza Begg SEO: ${f.rule}. ${f.detail} Fix: ${f.fix}`);
  if (opts.requireConfirmed && !a.confirmed) p.push("Tick \"I've read this guide and the facts are right\" and save.");
  return p;
}

export async function publishArticle(id: string, opts: { requireConfirmed?: boolean; note?: string } = {}): Promise<{ error?: string; problems?: string[]; results?: PublishResult[] }> {
  const a = await getArticle(id);
  if (!a) return { error: "Article not found." };
  if (a.status === "archived") return { error: "Restore the article to draft first." };
  const problems = await publishBlockers(a, { requireConfirmed: opts.requireConfirmed ?? true });
  if (problems.length) return { problems };
  const publishedAt = a.published_at ?? new Date().toISOString();
  const [targets, profile] = await Promise.all([getTargets(), getProfile()]);
  const results = await publishEverywhere({ ...a, published_at: publishedAt, status: "published" }, targets, profile);
  const failed = results.filter((r) => !r.ok);
  if (results.length && failed.length === results.length) {
    await q("UPDATE za_articles SET last_error = $2 WHERE id = $1", [id, failed.map((f) => `${f.target}: ${f.error}`).join("; ")]);
    return { error: `Couldn't publish: ${failed.map((f) => `${f.target}: ${f.error}`).join("; ")}` };
  }
  // Remember copies sent to a target that has since been turned off, so archiving can still take them down.
  const kept = a.published_to.filter((p) => p.target !== "site" && !results.some((r) => r.target === p.target));
  await q("UPDATE za_articles SET status='published', published_at=$2, published_to=$3, last_error=$4, updated_at=now() WHERE id=$1",
    [id, publishedAt, JSON.stringify([...results, ...kept]), failed.length ? failed.map((f) => `${f.target}: ${f.error}`).join("; ") : null]);
  refreshPages(a.slug);
  if (targets.site) await pingIndexNow([`${profile.appUrl}/guides/${a.slug}`, `${profile.appUrl}/guides`], profile.appUrl).catch(() => undefined);
  await logEvent(id, "published", [opts.note, ...results.map((r) => `${r.target}: ${r.ok ? r.url ?? "ok" : r.error}`)].filter(Boolean).join(" · "));
  return { results };
}

/** Move a guide back to draft or archive it. A published guide is taken down here, on WordPress and on GitHub. */
export async function setStatus(id: string, status: "draft" | "archived"): Promise<{ error?: string; stillLive?: string[] }> {
  if (status !== "draft" && status !== "archived") return { error: "Status must be draft or archived. Use publish to publish a guide." };
  const a = await getArticle(id);
  if (!a) return { error: "Article not found." };
  await q("UPDATE za_articles SET status=$2, confirmed = CASE WHEN $2 = 'draft' THEN false ELSE confirmed END, updated_at=now() WHERE id=$1", [a.id, status]);
  refreshPages(a.slug);
  const { record, stillLive } = await unpublishEverywhere(a, await getTargets());
  await q("UPDATE za_articles SET published_to=$2, last_error=$3 WHERE id=$1", [a.id, JSON.stringify(record), stillLive.length ? `Still live on ${stillLive.join("; ")}` : null]);
  await logEvent(a.id, status === "draft" ? "moved back to draft" : "archived", stillLive.length ? `still live on ${stillLive.join("; ")}` : undefined);
  return stillLive.length ? { stillLive } : {};
}

// ---------- Topics ----------

export async function refreshTopics(fetchImpl: typeof fetch = fetch): Promise<{ found: number; error?: string }> {
  const [profile, facts] = await Promise.all([getProfile(), getFacts()]);
  const seeds = seedQueries(profile, facts);
  if (!seeds.length) return { found: 0, error: "Add your niche and at least one service in Setup first." };
  const suggested: { seed: string; suggestions: string[] }[] = [];
  for (const seed of seeds) {
    try {
      const r = await fetchImpl(`https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=${encodeURIComponent(seed)}`, { signal: AbortSignal.timeout(8000) });
      if (r.ok) suggested.push({ seed, suggestions: parseSuggestions(await r.json()) });
    } catch { /* skip this seed */ }
  }
  const existing = await q<{ title: string; slug: string }>("SELECT title, slug FROM za_articles WHERE status <> 'archived'");
  const areas = facts.filter((f) => f.kind === "area").map((f) => f.label.replace(/,.*$/, ""));
  const ideas = rankIdeas(suggested, topicKeywords(profile, facts), existing, areas);
  await tx(async (t) => {
    for (const i of ideas) await t.query(`INSERT INTO za_topics(query, category, score, seeds) VALUES ($1,$2,$3,$4)
      ON CONFLICT (query) DO UPDATE SET score = EXCLUDED.score, seeds = EXCLUDED.seeds, last_seen_at = now()`, [i.query, i.category, i.score, i.seeds]);
  });
  return { found: ideas.length };
}

export interface TopicRow { id: string; query: string; category: string; score: number; seeds: string[]; status: string }
export const topicIdeas = (limit = 30) => q<TopicRow>("SELECT id::text, query, category, score, seeds, status FROM za_topics WHERE status = 'new' ORDER BY score DESC, id LIMIT $1", [limit]);
export const skipTopic = (id: string) => q("UPDATE za_topics SET status = 'skipped' WHERE id = $1", [id]);

// ---------- Writing ----------

/**
 * Time allowed per run. Vercel Hobby allows 300 seconds per request; on Pro, set ZEN_TIME_LIMIT_SECONDS=800 and change
 * maxDuration to 800 in the route files (see docs/deploy.md). The draft gets about half; the proofread gets the rest,
 * or runs in the next scheduled run if too little is left.
 */
export const TIME_LIMIT_MS = Math.min(800, Math.max(60, Number(process.env.ZEN_TIME_LIMIT_SECONDS) || 300)) * 1000;
export const WRITE_BUDGET_MS = TIME_LIMIT_MS - 20_000;
const DRAFT_MAX_MS = Math.min(360_000, Math.round(TIME_LIMIT_MS * 0.5));
const SAVE_RESERVE_MS = 20_000;

/** Draft a guide for one topic, review it and save it as a draft. Never publishes by itself. */
export async function writeFromTopic(topic: { id?: string; query: string; category?: string; format?: PageFormat }, source: Review["source"]): Promise<{ id?: string; error?: string; review?: Review }> {
  const started = Date.now();
  const [profile, facts] = await Promise.all([getProfile(), getFacts()]);
  const category = CATEGORIES.some((c) => c.key === topic.category) ? topic.category! : "other";
  const areas = facts.filter((f) => f.kind === "area").map((f) => f.label);
  const format: PageFormat = topic.format ?? formatFor(searchIntent(topic.query, areas));   // Raza Begg SEO: buyers get landing pages
  const prompt = buildDraftPrompt(titleCase(topic.query), category, profile, facts, format);
  let text: string;
  try { text = await runAi(prompt.system, prompt.user, { maxOutputTokens: 6500, timeoutMs: DRAFT_MAX_MS }); }
  catch (e) { return { error: (e as Error).message }; }
  const parsed = parseDraft(text);
  if ("error" in parsed) return { error: `The AI draft couldn't be read: ${parsed.error}` };
  const left = WRITE_BUDGET_MS - (Date.now() - started) - SAVE_RESERVE_MS;
  const r = await reviewDraft({ ...parsed, format }, Math.min(left, 300_000));
  const base = r.fixed.slug || slugify(r.fixed.title);
  const used = new Set((await q<{ slug: string }>("SELECT slug FROM za_articles WHERE slug LIKE $1", [`${base}%`])).map((x) => x.slug));
  let slug = base;
  for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
  const fixed = { ...r.fixed, slug, format };
  const axis = await axisFor(fixed);
  const review = makeReview(r, readinessProblems(fixed), axis, await seoFor(fixed, topic.query), source, topic.query);
  const saved = await saveArticle(null, { ...fixed, category, format }, source);
  if (saved.error || !saved.id) return { error: saved.error ?? "Couldn't save the draft." };
  await q("UPDATE za_articles SET review = $2 WHERE id = $1", [saved.id, JSON.stringify(review)]);
  if (topic.id) await q("UPDATE za_topics SET status = 'drafted', article_id = $2 WHERE id = $1", [topic.id, saved.id]);
  return { id: saved.id, review };
}

// ---------- Daily autopilot ----------

export const DAILY_TRIES = 3;
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: process.env.TIMEZONE || "America/Chicago" });
async function countAttempt(): Promise<number> {
  return (await q<{ tries: number }>("INSERT INTO za_runs(day, tries) VALUES ($1, 1) ON CONFLICT (day) DO UPDATE SET tries = za_runs.tries + 1 RETURNING tries", [today()]))[0].tries;
}

export interface Notifier { (subject: string, text: string, html?: string): Promise<void> }

/** Runs from the cron 3 times each morning. Writes one guide a day; in publish mode, publishes it when every code check is clean. */
export async function runDailyArticle(fetchImpl: typeof fetch = fetch, notify: Notifier = notifyOwner): Promise<Record<string, unknown>> {
  const mode = await getMode();
  if (mode === "off") return { status: "off" };
  const already = (await q<ArticleRow>(`SELECT ${COLS} FROM za_articles WHERE source = 'autopilot' AND (created_at AT TIME ZONE $1)::date = $2::date ORDER BY id DESC LIMIT 1`, [process.env.TIMEZONE || "America/Chicago", today()]))[0];
  if (already) {
    const rv = already.review;
    const pending = already.status === "draft" && rv && !rv.proofread.ok && (rv.proofread.error ?? "").startsWith(PROOFREAD_SKIPPED);
    if (!pending) return { status: "already ran today", articleId: already.id };
    const attempt = await countAttempt();
    const pr = await proofreadArticle(already.id, { source: "autopilot", topic: rv.topic });
    if (!pr.review) return { status: `error: ${pr.error}` };
    if (!pr.review.proofread.ok && isTransientAiError(pr.review.proofread.error ?? "") && attempt < DAILY_TRIES) return { status: "proofread pending", articleId: already.id, attempt };
    return finishDaily(mode, already.id, rv.topic ?? "", pr.review, attempt, notify);
  }
  const fresh = (await q<{ n: number; last: string | null }>("SELECT count(*) FILTER (WHERE status = 'new')::int AS n, max(last_seen_at) AS last FROM za_topics"))[0];
  if (!fresh.n || !fresh.last || Date.now() - new Date(fresh.last).getTime() > 7 * 864e5) await refreshTopics(fetchImpl).catch(() => undefined);
  const [topic] = await topicIdeas(1);
  if (!topic) return { status: "no topic ideas available (add services in Setup, then press Find topics)" };
  const attempt = await countAttempt();
  if (attempt > DAILY_TRIES) return { status: "gave up for today", attempt };
  const r = await writeFromTopic(topic, "autopilot");
  if (r.error || !r.id) {
    const error = r.error ?? "Couldn't save the draft.";
    if (isTransientAiError(error) && attempt < DAILY_TRIES) return { status: `will retry: ${error}`, attempt };
    await notify(`Daily guide couldn't be written: ${topic.query}`, `Zen Articles tried to write "${topic.query}" but stopped:\n\n${error}\n\nIt tries again tomorrow.`);
    return { status: `error: ${error}`, attempt };
  }
  if ((r.review!.proofread.error ?? "").startsWith(PROOFREAD_SKIPPED) && attempt < DAILY_TRIES) return { status: "drafted, proofread pending", articleId: r.id, attempt };
  return finishDaily(mode, r.id, topic.query, r.review!, attempt, notify);
}

async function finishDaily(mode: string, id: string, topicQuery: string, rv: Review, attempt: number, notify: Notifier) {
  const codeClean = !rv.issues.length && !rv.problems.length && !rv.axis?.blocking && !seoBlocking(rv.seo);
  const canPublish = codeClean && (rv.proofread.ok || attempt >= DAILY_TRIES || !isTransientAiError(rv.proofread.error ?? ""));
  let published = false, blocked = "";
  if (mode === "publish" && canPublish) {
    const pub = await publishArticle(id, { requireConfirmed: false, note: "autopilot: every code check clean" });
    published = !pub.error && !pub.problems?.length;
    if (!published) blocked = pub.error ?? pub.problems!.join("; ");
  }
  const a = await getArticle(id);
  const profile = await getProfile();
  const review = `${profile.appUrl}/admin/articles/${id}`;
  const guideUrl = `${profile.appUrl}/guides/${a?.slug}`;
  const email: ApprovalEmail = {
    headline: published ? `Published: ${a?.title ?? topicQuery}` : `Ready for your approval: ${a?.title ?? topicQuery}`,
    href: published ? guideUrl : review,
    buttonLabel: published ? "View the live guide" : "Review and approve",
    sections: [
      published
        ? { tone: rv.proofread.ok ? "ok" : "warn", title: "Status", items: [`Live at ${guideUrl}`, ...(rv.proofread.ok ? [] : ["The AI proofread didn't answer today, so it went out on the code checks alone. Worth a quick read."])] }
        : { tone: "info", title: "Status", items: [`Not published yet. Approve it at ${review}`, ...(mode === "publish" ? [`Not published automatically because: ${blocked || "some checks need a person"}`] : [])] },
      { tone: "info", title: "Search topic", items: [`"${topicQuery}"`] },
      { tone: "info", title: "Length", items: [`${a ? wordCount(`${a.intro} ${a.body_md}`).toLocaleString("en-US") : 0} words`] },
      { tone: rv.proofread.ok ? "ok" : "warn", title: "Proofread", items: [rv.proofread.ok ? `Done (${rv.proofread.changes.length} fixes)` : `Not done: ${rv.proofread.error}`] },
      { tone: rv.issues.length ? "warn" : "ok", title: "Cross-check", items: rv.issues.length ? [`${rv.issues.length} item(s) to confirm`, ...rv.issues.slice(0, 8).map((i) => `${i.text}: ${i.detail}`)] : ["Every price, percentage, date, phone number and link we found matches your facts"] },
      { tone: "info", title: `Fixed automatically (${rv.corrections?.length ?? 0})`, items: (rv.corrections ?? []).slice(0, 8) },
      ...(rv.seo ? [{ tone: seoBlocking(rv.seo) ? "bad" : "ok", title: "Raza Begg SEO", items: [seoSummary(rv.seo)] } as Section] : []),
      ...(rv.axis ? [{ tone: rv.axis.blocking ? "bad" : rv.axis.findings.some((f) => f.level !== "low") ? "warn" : "ok", title: "Google Axis", items: [axisSummary(rv.axis), ...rv.axis.findings.filter((f) => f.level !== "low").slice(0, 6).map((f) => `[${f.level}] ${f.rule}: ${f.detail}`)] } as Section] : []),
      { tone: "bad", title: "Before publishing", items: rv.problems.slice(0, 8) },
    ],
  };
  await notify(email.headline, approvalText(email), approvalHtml(email));
  return { status: published ? "published" : "drafted", articleId: id, published, attempt };
}

/** Email the owner through an optional webhook (Zapier/Make/n8n) or Resend. Silent if neither is set. */
export async function notifyOwner(subject: string, text: string, html?: string): Promise<void> {
  try {
    if (process.env.NOTIFY_WEBHOOK_URL) await fetch(process.env.NOTIFY_WEBHOOK_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subject, text }), signal: AbortSignal.timeout(10_000) });
    if (process.env.RESEND_API_KEY && process.env.NOTIFY_EMAIL) await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: process.env.NOTIFY_FROM || "Zen Articles <onboarding@resend.dev>", to: process.env.NOTIFY_EMAIL, subject, text, ...(html ? { html } : {}) }), signal: AbortSignal.timeout(10_000) });
  } catch (e) { console.error("[notify]", (e as Error).message); }
  await setSetting("last_notice", { subject, at: new Date().toISOString() }).catch(() => undefined);
}

export const lastNotice = () => getSetting<{ subject: string; at: string } | null>("last_notice", null);
export type { TopicIdea };
