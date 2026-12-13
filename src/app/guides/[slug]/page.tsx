import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getArticle } from "@/lib/articles";
import { getProfile } from "@/lib/settings";
import { renderMarkdown } from "@/engine/markdown";

export const revalidate = 300;

async function load(slug: string) {
  if (!/^[a-z0-9-]{1,90}$/.test(slug)) return null;
  const a = await getArticle(slug).catch(() => null);
  return a && a.status === "published" ? a : null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const a = await load((await params).slug);
  if (!a) return { title: "Not found" };
  const p = await getProfile();
  const url = p.url ? `${p.url}/guides/${a.slug}` : undefined;
  return { title: a.seo_title || a.title, description: a.meta_description ?? undefined, alternates: { canonical: url },
    openGraph: { type: "article", title: a.seo_title || a.title, description: a.meta_description ?? undefined, url, siteName: p.name || undefined, publishedTime: a.published_at ?? undefined, modifiedTime: a.updated_at } };
}

export default async function Guide({ params }: { params: Promise<{ slug: string }> }) {
  const a = await load((await params).slug);
  if (!a) notFound();
  const p = await getProfile();
  const { html, headings } = renderMarkdown(a.body_md);
  const url = `${p.url}/guides/${a.slug}`;
  const ld = [
    { "@context": "https://schema.org", "@type": "Article", headline: a.title, description: a.meta_description, datePublished: a.published_at, dateModified: a.updated_at, mainEntityOfPage: url,
      author: { "@type": "Organization", name: p.name || undefined, url: p.url || undefined }, publisher: { "@type": "Organization", name: p.name || undefined, url: p.url || undefined } },
    ...(a.faqs.length ? [{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: a.faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }] : []),
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Guides", item: `${p.url}/guides` }, { "@type": "ListItem", position: 2, name: a.title, item: url }] },
  ];
  const updated = new Date(a.updated_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  return (
    <main className="wrap narrow">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <p className="small muted"><Link href="/guides">← All guides</Link></p>
      <article className="prose">
        <h1>{a.title}</h1>
        <p className="small muted">Updated {updated}{p.name ? ` · ${p.name}` : ""}</p>
        <p style={{ fontSize: "1.15rem" }}>{a.intro}</p>
        {headings.length >= 3 && <nav className="card small" aria-label="On this page"><strong>On this page</strong><ul>{headings.map((h) => <li key={h.id}><a href={`#${h.id}`}>{h.text}</a></li>)}</ul></nav>}
        <div dangerouslySetInnerHTML={{ __html: html }} />
        {a.faqs.length > 0 && <section aria-labelledby="faq-h"><h2 id="faq-h">Frequently asked questions</h2>{a.faqs.map((f, i) => <div key={i}><h3>{f.q}</h3><p>{f.a}</p></div>)}</section>}
        {a.source_urls.length > 0 && <section aria-labelledby="src-h"><h2 id="src-h">Sources</h2><ul>{a.source_urls.map((u) => <li key={u}><a href={u} target="_blank" rel="noopener nofollow">{u.replace(/^https:\/\//, "")}</a></li>)}</ul></section>}
      </article>
    </main>
  );
}
