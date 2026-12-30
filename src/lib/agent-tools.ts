import "server-only";
import { q } from "./db";
import { aiChain } from "./ai";
import { getFacts, getMode, getProfile, getTargets, setSetting, type AutopilotMode } from "./settings";
import { seoFor, getArticle, listArticles, proofreadArticle, publishArticle, refreshTopics, saveArticle, setStatus, topicIdeas, writeFromTopic } from "./articles";
import { liveLinks } from "./publish";
import { parseDraft } from "@/engine/prompt";
import { CATEGORIES, wordCount, type Faq } from "@/engine/types";
import { shareKit } from "@/engine/rbseo";

/**
 * Everything an AI agent (or a script) can do with Zen Articles. The MCP server, the REST API (/api/v1/<tool>) and
 * /openapi.json are all generated from this one list, so they always match.
 */
type Json = Record<string, unknown>;
export interface AgentTool { name: string; description: string; input: Json; run: (args: Json) => Promise<unknown>; slow?: boolean }

const str = (v: unknown, max = 5000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const obj = (props: Json, required: string[] = []): Json => ({ type: "object", properties: props, required, additionalProperties: false });
const KINDS = ["service", "area", "price", "phone", "fact", "source"];

function summary(a: NonNullable<Awaited<ReturnType<typeof getArticle>>>) {
  return { id: a.id, slug: a.slug, title: a.title, status: a.status, words: wordCount(`${a.intro} ${a.body_md}`), checks_passed: a.review?.passed ?? null, published_at: a.published_at, updated_at: a.updated_at };
}
function full(a: NonNullable<Awaited<ReturnType<typeof getArticle>>>, appUrl: string) {
  return { ...summary(a), format: a.format ?? "guide", seo_title: a.seo_title, meta_description: a.meta_description, category: a.category, intro: a.intro, body_md: a.body_md, faqs: a.faqs, source_urls: a.source_urls, review: a.review, published_to: liveLinks(a, appUrl) };
}

export const TOOLS: AgentTool[] = [
  { name: "get_site", description: "The site's profile (name, niche, audience, location), how many verified facts it has, the AI connection, publishing targets and autopilot mode. Call this first.",
    input: obj({}), run: async () => {
      const [profile, facts, mode, targets] = await Promise.all([getProfile(), getFacts(), getMode(), getTargets()]);
      const chain = await aiChain();
      return { profile, facts_by_kind: Object.fromEntries(KINDS.map((k) => [k, facts.filter((f) => f.kind === k).length])), ai: chain.length ? chain.map((e) => `${e.provider} · ${e.model}`) : "not connected", autopilot_mode: mode,
        publishing: { site: targets.site, wordpress: targets.wordpress.on, github: targets.github.on } };
    } },
  { name: "list_facts", description: "Every verified fact. Articles may only state prices, dates, phone numbers and links found here; anything else is removed before publishing.",
    input: obj({}), run: async () => ({ facts: await getFacts() }) },
  { name: "add_fact", description: "Add a verified fact. Only add facts the business owner has confirmed are true today.",
    input: obj({ kind: { type: "string", enum: KINDS }, label: { type: "string", description: "e.g. 'Roof inspection' or 'Plano, TX'" }, value: { type: "string", description: "e.g. '$150, about one hour'" }, url: { type: "string", description: "Optional https source" } }, ["kind", "label"]),
    run: async (a) => {
      const kind = str(a.kind), label = str(a.label, 200), url = str(a.url, 500);
      if (!KINDS.includes(kind) || !label) throw new Error("kind and label are required.");
      if (url && !url.startsWith("https://")) throw new Error("url must start with https://");
      const r = await q<{ id: string }>("INSERT INTO za_facts(kind, label, value, url) VALUES ($1,$2,$3,$4) RETURNING id::text", [kind, label, str(a.value, 1000), url || null]);
      return { id: r[0].id };
    } },
  { name: "delete_fact", description: "Remove a fact by id.", input: obj({ id: { type: "string" } }, ["id"]),
    run: async (a) => { await q("DELETE FROM za_facts WHERE id = $1", [str(a.id)]); return { ok: true }; } },
  { name: "find_topics", description: "Ask Google's search suggestions what people search for, based on the site's services and areas, and store ranked topic ideas.",
    input: obj({}), slow: true, run: async () => refreshTopics() },
  { name: "list_topics", description: "Topic ideas not written yet, best first.", input: obj({ limit: { type: "integer", minimum: 1, maximum: 100 } }),
    run: async (a) => ({ topics: await topicIdeas(Math.min(100, Math.max(1, Number(a.limit) || 20))) }) },
  { name: "write_article", description: "Write a ~1,200-word guide for a search phrase from the verified facts: draft, proofread, Humanizer, cross-check, self-correct and Google Axis audit. Saves a draft (never publishes). Takes 2–8 minutes.",
    input: obj({ topic: { type: "string", description: "What someone would type into Google" }, topic_id: { type: "string", description: "Or the id of a topic from list_topics" }, category: { type: "string", enum: CATEGORIES.map((c) => c.key) }, format: { type: "string", enum: ["landing", "guide"], description: "Leave out to choose by search intent: buyer searches get a short landing page" } }), slow: true,
    run: async (a) => {
      let t: { id?: string; query: string; category?: string } | undefined;
      if (str(a.topic_id)) t = (await q<{ id: string; query: string; category: string }>("SELECT id::text, query, category FROM za_topics WHERE id = $1", [str(a.topic_id)]))[0];
      else if (str(a.topic, 200).length >= 5) t = { query: str(a.topic, 200), category: str(a.category) };
      if (!t) throw new Error("Give a topic (5+ characters) or a valid topic_id.");
      const r = await writeFromTopic({ ...t, ...(a.format === "landing" || a.format === "guide" ? { format: a.format } : {}) }, "manual");
      if (r.error || !r.id) throw new Error(r.error ?? "Couldn't write it.");
      return { id: r.id, review: r.review };
    } },
  { name: "import_draft", description: "Save a draft you wrote yourself (Markdown starting with '# Title', or JSON with title/intro/body_md/faqs/source_urls). Then call check_article.",
    input: obj({ draft: { type: "string" } }, ["draft"]), run: async (a) => {
      const p = parseDraft(str(a.draft, 80000));
      if ("error" in p) throw new Error(p.error);
      const r = await saveArticle(null, p, "agent");
      if (r.error) throw new Error(r.error);
      return { id: r.id };
    } },
  { name: "list_articles", description: "Guides on the site (drafts and published unless a status is given).", input: obj({ status: { type: "string", enum: ["draft", "published", "archived"] } }),
    run: async (a) => ({ articles: (await listArticles(str(a.status) || undefined)).map(summary) }) },
  { name: "get_article", description: "One guide in full, with its latest check report.", input: obj({ id: { type: "string", description: "Article id or slug" } }, ["id"]),
    run: async (a) => { const x = await getArticle(str(a.id, 100)); if (!x) throw new Error("Article not found."); return full(x, (await getProfile()).appUrl); } },
  { name: "update_article", description: "Edit a draft. Only the fields you pass change. Call check_article afterwards.",
    input: obj({ id: { type: "string" }, title: { type: "string" }, slug: { type: "string" }, seo_title: { type: "string" }, meta_description: { type: "string" }, category: { type: "string" }, format: { type: "string", enum: ["landing", "guide"] }, intro: { type: "string" }, body_md: { type: "string" },
      faqs: { type: "array", items: obj({ q: { type: "string" }, a: { type: "string" } }, ["q", "a"]) }, source_urls: { type: "array", items: { type: "string" } } }, ["id"]),
    run: async (a) => {
      const cur = await getArticle(str(a.id, 100));
      if (!cur) throw new Error("Article not found.");
      if (cur.status !== "draft") throw new Error("Only drafts can be edited. Call set_article_status with status 'draft' first.");
      const pick = (k: string, fallback: string | null) => (typeof a[k] === "string" ? str(a[k], 60000) : fallback);
      const r = await saveArticle(cur.id, { title: pick("title", cur.title)!, slug: pick("slug", cur.slug)!, seo_title: pick("seo_title", cur.seo_title), meta_description: pick("meta_description", cur.meta_description), category: pick("category", cur.category)!, format: (pick("format", cur.format ?? "guide") === "landing" ? "landing" : "guide"),
        intro: pick("intro", cur.intro)!, body_md: pick("body_md", cur.body_md)!, faqs: Array.isArray(a.faqs) ? (a.faqs as Faq[]).slice(0, 8) : cur.faqs, source_urls: Array.isArray(a.source_urls) ? (a.source_urls as string[]).filter((u) => typeof u === "string") : cur.source_urls, confirmed: false });
      if (r.error) throw new Error(r.error);
      return { id: cur.id };
    } },
  { name: "check_article", description: "Run the full review on a draft: AI proofread, Humanizer, cross-check against the verified facts, self-correction and Google Axis. Saves the corrected text. Takes 1–5 minutes.",
    input: obj({ id: { type: "string" } }, ["id"]), slow: true, run: async (a) => { const r = await proofreadArticle(str(a.id, 100)); if (r.error) throw new Error(r.error); return { review: r.review }; } },
  { name: "publish_article", description: "Publish a draft to every enabled target (this site's /guides, WordPress, GitHub). Refused, with the reasons, unless every code check is clean: readiness rules, cross-check and no Critical/High Google Axis finding.",
    input: obj({ id: { type: "string" } }, ["id"]), slow: true, run: async (a) => {
      const r = await publishArticle(str(a.id, 100), { requireConfirmed: false, note: "published by an AI agent" });
      if (r.problems?.length) return { published: false, problems: r.problems };
      if (r.error) throw new Error(r.error);
      return { published: true, results: r.results };
    } },
  { name: "set_article_status", description: "Move a guide back to draft (to edit it) or archive it. Either way a published guide is taken offline here, on WordPress and on GitHub; still_live lists anything that couldn't be removed.",
    input: obj({ id: { type: "string" }, status: { type: "string", enum: ["draft", "archived"] } }, ["id", "status"]),
    run: async (a) => { const r = await setStatus(str(a.id, 100), str(a.status) as "draft" | "archived"); if (r.error) throw new Error(r.error); return { ok: true, ...(r.stillLive ? { still_live: r.stillLive } : {}) }; } },
  { name: "seo_audit", description: "Raza Begg SEO checklist for a guide: search intent, page format, title/intro match, answer-first, call to action, FAQs, internal links. High findings block publishing.",
    input: obj({ id: { type: "string" } }, ["id"]), run: async (a) => { const x = await getArticle(str(a.id, 100)); if (!x) throw new Error("Article not found."); return seoFor(x, x.review?.topic, x.id); } },
  { name: "get_share_kit", description: "Drafts for posting a published guide's answer on Reddit, X, LinkedIn, YouTube Shorts and Medium, so answer engines can find and cite it (GEO). Post by hand, follow each community's rules.",
    input: obj({ id: { type: "string" } }, ["id"]), run: async (a) => {
      const x = await getArticle(str(a.id, 100));
      if (!x || x.status !== "published") throw new Error("Publish the guide first.");
      const p = await getProfile();
      return shareKit(x, p, `${p.appUrl}/guides/${x.slug}`);
    } },
  { name: "set_autopilot", description: "Daily autopilot: 'off', 'draft' (write one a day, a person approves) or 'publish' (publish by itself when every code check is clean).",
    input: obj({ mode: { type: "string", enum: ["off", "draft", "publish"] } }, ["mode"]),
    run: async (a) => { const m = str(a.mode) as AutopilotMode; if (!["off", "draft", "publish"].includes(m)) throw new Error("mode must be off, draft or publish"); await setSetting("autopilot_mode", m); return { mode: m }; } },
];

export async function runTool(name: string, args: unknown): Promise<unknown> {
  const t = TOOLS.find((x) => x.name === name);
  if (!t) throw new Error(`Unknown tool "${name}".`);
  return t.run(args && typeof args === "object" && !Array.isArray(args) ? (args as Json) : {});
}
