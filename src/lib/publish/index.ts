import "server-only";
import { renderMarkdown } from "@/engine/markdown";
import type { ArticleRow } from "../articles";
import type { PublishTargets } from "../settings";
import type { SiteProfile } from "@/engine/types";

export interface PublishResult { target: string; ok: boolean; url?: string; error?: string }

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

async function toWordPress(a: ArticleRow, t: PublishTargets["wordpress"], p: SiteProfile): Promise<PublishResult> {
  const pw = process.env.WORDPRESS_APP_PASSWORD;
  if (!t.url || !t.user || !pw) return { target: "wordpress", ok: false, error: "WordPress address, username or WORDPRESS_APP_PASSWORD is missing." };
  const base = t.url.replace(/\/$/, "");
  const auth = `Basic ${Buffer.from(`${t.user}:${pw.replace(/\s+/g, "")}`).toString("base64")}`;
  const prev = a.published_to.find((p) => p.target === "wordpress" && p.ok && p.id);
  const res = await fetch(`${base}/wp-json/wp/v2/posts${prev ? `/${prev.id}` : ""}`, {
    method: "POST", headers: { Authorization: auth, "Content-Type": "application/json" }, signal: AbortSignal.timeout(30_000),
    body: JSON.stringify({ title: a.title, slug: a.slug, status: t.status, content: articleHtml(a, p), excerpt: a.meta_description ?? "" }),
  }).catch((e) => ({ ok: false, status: 0, text: async () => (e as Error).message, json: async () => ({}) }) as unknown as Response);
  if (!res.ok) return { target: "wordpress", ok: false, error: `WordPress ${res.status}: ${(await res.text()).slice(0, 200)}` };
  const j = await res.json() as { id?: number; link?: string };
  return { target: "wordpress", ok: true, url: j.link, ...(j.id ? { id: String(j.id) } : {}) } as PublishResult;
}

async function toGitHub(a: ArticleRow, t: PublishTargets["github"], p: SiteProfile): Promise<PublishResult> {
  const token = process.env.GITHUB_TOKEN;
  if (!t.repo || !token) return { target: "github", ok: false, error: "GitHub repository or GITHUB_TOKEN is missing." };
  const path = `${t.dir.replace(/^\/|\/$/g, "")}/${a.slug}.md`;
  const api = `https://api.github.com/repos/${t.repo}/contents/${path}`;
  const h = { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "zen-articles" };
  const existing = await fetch(`${api}?ref=${encodeURIComponent(t.branch)}`, { headers: h }).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { sha?: string } | null;
  const res = await fetch(api, { method: "PUT", headers: h, body: JSON.stringify({ message: `${existing?.sha ? "Update" : "Add"} guide: ${a.title}`, content: Buffer.from(articleMarkdown(a, p)).toString("base64"), branch: t.branch, ...(existing?.sha ? { sha: existing.sha } : {}) }) })
    .catch((e) => ({ ok: false, status: 0, text: async () => (e as Error).message }) as unknown as Response);
  if (!res.ok) return { target: "github", ok: false, error: `GitHub ${res.status}: ${(await res.text()).slice(0, 200)}` };
  return { target: "github", ok: true, url: `https://github.com/${t.repo}/blob/${t.branch}/${path}` };
}

export async function publishEverywhere(a: ArticleRow, targets: PublishTargets, profile: SiteProfile): Promise<PublishResult[]> {
  const out: PublishResult[] = [];
  if (targets.site) out.push({ target: "site", ok: true, url: `${profile.url}/guides/${a.slug}` });
  if (targets.wordpress.on) out.push(await toWordPress(a, targets.wordpress, profile));
  if (targets.github.on) out.push(await toGitHub(a, targets.github, profile));
  return out;
}
