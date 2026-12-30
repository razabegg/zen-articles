import "server-only";
import { renderMarkdown } from "@/engine/markdown";
import type { ArticleRow } from "../articles";
import type { PublishTargets } from "../settings";
import type { SiteProfile } from "@/engine/types";

export interface PublishResult { target: string; ok: boolean; url?: string; error?: string; id?: string; /** Taken down again after publishing. */ removed?: boolean }

/** The article as clean HTML (escaped Markdown + FAQ section), for WordPress and other HTML targets. */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ctaHtml = (p?: Pick<SiteProfile, "ctaText" | "ctaUrl">) => (p?.ctaText && p.ctaUrl && /^(https:\/\/|tel:|mailto:|\/)/.test(p.ctaUrl) ? `\n<p class="zen-cta"><a href="${esc(p.ctaUrl)}"><strong>${esc(p.ctaText)} →</strong></a></p>\n` : "");

export function articleHtml(a: ArticleRow, p?: Pick<SiteProfile, "ctaText" | "ctaUrl">): string {
  const intro = renderMarkdown(a.intro).html;
  const body = intro + ctaHtml(p) + renderMarkdown(a.body_md).html + ctaHtml(p);
  const faqs = a.faqs.length ? `\n<h2>Frequently asked questions</h2>\n${a.faqs.map((f) => renderMarkdown(`### ${f.q}\n\n${f.a}`).html).join("\n")}` : "";
  return body + faqs;
}

/** The article as Markdown with front matter, for static sites (Next.js, Astro, Hugo, Jekyll…). */
export function articleMarkdown(a: ArticleRow, p?: Pick<SiteProfile, "ctaText" | "ctaUrl">): string {
  const yaml = (s: string) => JSON.stringify(s);
  const fm = ["---", `title: ${yaml(a.title)}`, `description: ${yaml(a.meta_description ?? "")}`, `slug: ${yaml(a.slug)}`, `date: ${yaml((a.published_at ?? new Date().toISOString()).slice(0, 10))}`, `category: ${yaml(a.category)}`, `format: ${yaml(a.format ?? "guide")}`, ...(p?.ctaText && p.ctaUrl ? [`cta: ${yaml(p.ctaText)}`, `ctaUrl: ${yaml(p.ctaUrl)}`] : []),
    ...(a.seo_title ? [`seoTitle: ${yaml(a.seo_title)}`] : []), ...(a.faqs.length ? ["faqs:", ...a.faqs.flatMap((f) => [`  - q: ${yaml(f.q)}`, `    a: ${yaml(f.a)}`])] : []), "---", ""].join("\n");
  const cta = p?.ctaText && p.ctaUrl ? `\n\n**[${p.ctaText} →](${p.ctaUrl})**` : "";
  return `${fm}${a.intro}${cta}\n\n${a.body_md}${cta}\n`;
}

const sameSite = (url: string | undefined, base: string) => { try { return new URL(url!).host.replace(/^www\./, "") === new URL(base).host.replace(/^www\./, ""); } catch { return false; } };

async function toWordPress(a: ArticleRow, t: PublishTargets["wordpress"], p: SiteProfile): Promise<PublishResult> {
  const pw = process.env.WORDPRESS_APP_PASSWORD;
  if (!t.url || !t.user || !pw) return { target: "wordpress", ok: false, error: "WordPress address, username or WORDPRESS_APP_PASSWORD is missing." };
  const base = t.url.replace(/\/$/, "");
  const auth = `Basic ${Buffer.from(`${t.user}:${pw.replace(/\s+/g, "")}`).toString("base64")}`;
  const prev = a.published_to.find((p) => p.target === "wordpress" && p.id && sameSite(p.url, base));
  const res = await fetch(`${base}/wp-json/wp/v2/posts${prev ? `/${prev.id}` : ""}`, {
    method: "POST", headers: { Authorization: auth, "Content-Type": "application/json" }, signal: AbortSignal.timeout(30_000),
    body: JSON.stringify({ title: a.title, slug: a.slug, status: t.status, content: articleHtml(a, p), excerpt: a.meta_description ?? "" }),
  }).catch((e) => ({ ok: false, status: 0, text: async () => (e as Error).message, json: async () => ({}) }) as unknown as Response);
  if (!res.ok) return { target: "wordpress", ok: false, error: `WordPress ${res.status}: ${(await res.text()).slice(0, 200)}`, ...(prev ? { id: prev.id, url: prev.url } : {}) };
  const j = await res.json() as { id?: number; link?: string };
  return { target: "wordpress", ok: true, url: j.link, ...(j.id ? { id: String(j.id) } : {}) } as PublishResult;
}

async function toGitHub(a: ArticleRow, t: PublishTargets["github"], p: SiteProfile): Promise<PublishResult> {
  const token = process.env.GITHUB_TOKEN;
  if (!t.repo || !token) return { target: "github", ok: false, error: "GitHub repository or GITHUB_TOKEN is missing." };
  const path = `${t.dir.replace(/^\/|\/$/g, "")}/${a.slug}.md`;
  const url = `https://github.com/${t.repo}/blob/${t.branch}/${path}`;
  const api = `https://api.github.com/repos/${t.repo}/contents/${path}`;
  const h = { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "zen-articles" };
  const existing = await fetch(`${api}?ref=${encodeURIComponent(t.branch)}`, { headers: h }).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { sha?: string } | null;
  const res = await fetch(api, { method: "PUT", headers: h, body: JSON.stringify({ message: `${existing?.sha ? "Update" : "Add"} guide: ${a.title}`, content: Buffer.from(articleMarkdown(a, p)).toString("base64"), branch: t.branch, ...(existing?.sha ? { sha: existing.sha } : {}) }) })
    .catch((e) => ({ ok: false, status: 0, text: async () => (e as Error).message }) as unknown as Response);
  if (!res.ok) return { target: "github", ok: false, error: `GitHub ${res.status}: ${(await res.text()).slice(0, 200)}`, ...(existing?.sha ? { url } : {}) };
  return { target: "github", ok: true, url };
}

export async function publishEverywhere(a: ArticleRow, targets: PublishTargets, profile: SiteProfile): Promise<PublishResult[]> {
  const out: PublishResult[] = [];
  if (targets.site) out.push({ target: "site", ok: true, url: `${profile.appUrl}/guides/${a.slug}` });
  if (targets.wordpress.on) out.push(await toWordPress(a, targets.wordpress, profile));
  if (targets.github.on) out.push(await toGitHub(a, targets.github, profile));
  return out;
}

const offline = (e: unknown) => ({ ok: false, status: 0, text: async () => (e as Error).message, json: async () => ({}) }) as unknown as Response;

async function fromWordPress(r: PublishResult, t: PublishTargets["wordpress"]): Promise<string | null> {
  const pw = process.env.WORDPRESS_APP_PASSWORD, base = t.url.replace(/\/$/, "");
  if (!r.id || !t.user || !pw || !sameSite(r.url, base)) return "the WordPress settings no longer match the site it was sent to";
  const res = await fetch(`${base}/wp-json/wp/v2/posts/${r.id}`, {
    method: "POST", headers: { Authorization: `Basic ${Buffer.from(`${t.user}:${pw.replace(/\s+/g, "")}`).toString("base64")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ status: "draft" }), signal: AbortSignal.timeout(30_000),
  }).catch(offline);
  if (res.ok) return null;
  const why = (await res.text()).slice(0, 200);
  return res.status === 410 || (res.status === 404 && why.includes("rest_post_invalid_id")) ? null : `WordPress ${res.status}: ${why}`;   // already deleted there
}

async function fromGitHub(r: PublishResult, t: PublishTargets["github"], title: string): Promise<string | null> {
  const token = process.env.GITHUB_TOKEN, prefix = `https://github.com/${t.repo}/blob/${t.branch}/`;
  if (!token || !t.repo || !r.url?.startsWith(prefix)) return "the GitHub settings no longer match the repository it was sent to";
  const api = `https://api.github.com/repos/${t.repo}/contents/${r.url.slice(prefix.length)}`;
  const headers = { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "zen-articles" };
  const cur = await fetch(`${api}?ref=${encodeURIComponent(t.branch)}`, { headers, signal: AbortSignal.timeout(30_000) }).catch(offline);
  if (!cur.ok) {
    // GitHub also answers 404 when the token can't see the repository, so check that before calling the file gone.
    if (cur.status === 404 && (await fetch(`https://api.github.com/repos/${t.repo}/branches/${encodeURIComponent(t.branch)}`, { headers, signal: AbortSignal.timeout(30_000) }).catch(offline)).ok) return null;
    return `GitHub ${cur.status}: ${(await cur.text()).slice(0, 200)}`;
  }
  const { sha } = await cur.json() as { sha?: string };
  const res = await fetch(api, { method: "DELETE", headers, body: JSON.stringify({ message: `Remove guide: ${title}`, sha, branch: t.branch }), signal: AbortSignal.timeout(30_000) }).catch(offline);
  return res.ok ? null : `GitHub ${res.status}: ${(await res.text()).slice(0, 200)}`;
}

/** Where a guide is live. The app's own link is worked out fresh, so one saved under an old or wrong SITE_URL is corrected. */
export const liveLinks = (a: Pick<ArticleRow, "slug" | "published_to">, appUrl: string): PublishResult[] =>
  a.published_to.map((r) => (r.target === "site" && r.ok ? { ...r, url: `${appUrl}/guides/${a.slug}` } : r));

/**
 * Take a guide down everywhere it was sent: the WordPress post becomes a draft (publishing again updates the same post) and
 * the GitHub file is deleted. Returns the updated publishing record and, in plain words, anything still live.
 */
export async function unpublishEverywhere(a: Pick<ArticleRow, "title" | "published_to">, targets: PublishTargets): Promise<{ record: PublishResult[]; stillLive: string[] }> {
  const record: PublishResult[] = [], stillLive: string[] = [];
  for (const r of a.published_to) {
    // A failed update can leave the earlier version live, so an entry with an address counts too.
    if (r.removed || (!r.ok && !r.url)) { record.push(r); continue; }
    const problem = r.target === "wordpress" ? await fromWordPress(r, targets.wordpress) : r.target === "github" ? await fromGitHub(r, targets.github, a.title) : null;
    if (problem) stillLive.push(`${r.target === "github" ? "GitHub" : "WordPress"}${r.url ? ` (${r.url})` : ""}: ${problem}`);
    record.push(problem ? r : { ...r, removed: true });
  }
  return { record, stillLive };
}
