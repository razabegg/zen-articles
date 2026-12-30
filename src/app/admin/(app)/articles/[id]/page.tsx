import Link from "next/link";
import { notFound } from "next/navigation";
import { KeepForm } from "@/components/KeepForm";
import { Notice } from "@/components/Notice";
import { Submit } from "@/components/Submit";
import { AxisCard, ReviewReport, SeoCard } from "@/components/ReviewReport";
import { ShareKit } from "@/components/ShareKit";
import { shareKit } from "@/engine/rbseo";
import { getProfile } from "@/lib/settings";
import { liveLinks } from "@/lib/publish";
import { proofreadAction, publishAction, saveArticleAction, statusAction } from "../../../actions";
import { articleHistory, axisFor, getArticle, seoFor } from "@/lib/articles";
import { CATEGORIES, faqsToText, wordCount } from "@/engine/types";

export const maxDuration = 300; // Vercel Hobby limit. On Pro you can use 800 (see docs/deploy.md).

export default async function EditArticle({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!/^\d+$/.test(id)) notFound();
  const a = await getArticle(id);
  if (!a) notFound();
  const [axis, seo, history, profile] = await Promise.all([axisFor(a, id), seoFor(a, a.review?.topic, id), articleHistory(id), getProfile()]);
  const editable = a.status === "draft";
  return (
    <>
      <p><Link href="/admin">← Dashboard</Link></p>
      <h1>{a.title}</h1>
      <p className="soft small">/{a.slug} · {wordCount(`${a.intro} ${a.body_md}`)} words · <span className={`pill ${a.status}`}>{a.status}</span>{a.status === "published" && <> · <Link href={`/guides/${a.slug}`} target="_blank">view ↗</Link></>}</p>
      <Notice sp={sp} />
      {a.last_error && <p className="note bad">Last problem: {a.last_error}</p>}

      <section className="card" aria-labelledby="pub-h">
        <h2 id="pub-h">Checks and publishing</h2>
        {a.review && <ReviewReport r={a.review} />}
        <SeoCard r={seo} />
        <AxisCard r={axis} />
        <div className="row">
          {editable && <KeepForm action={proofreadAction} include="edit"><input type="hidden" name="id" value={a.id} /><Submit pending="Proofreading and checking (1–5 min)…" className="btn secondary">🔎 Proofread &amp; check</Submit></KeepForm>}
          {editable && <KeepForm action={publishAction} include="edit"><input type="hidden" name="id" value={a.id} /><Submit pending="Publishing…">Publish</Submit></KeepForm>}
          {a.status === "published" && <KeepForm action={publishAction} include="edit"><input type="hidden" name="id" value={a.id} /><Submit pending="Updating…" className="btn secondary">Re-send to publishing targets</Submit></KeepForm>}
          {a.status !== "draft" && <KeepForm action={statusAction} include="edit"><input type="hidden" name="id" value={a.id} /><input type="hidden" name="to" value="draft" /><button className="btn secondary">Back to draft (edit)</button></KeepForm>}
          {a.status !== "archived" && <KeepForm action={statusAction} include="edit"><input type="hidden" name="id" value={a.id} /><input type="hidden" name="to" value="archived" /><button className="btn danger">Archive</button></KeepForm>}
        </div>
        {a.published_to.length > 0 && <ul className="small" style={{ marginTop: 12 }}>{liveLinks(a, profile.appUrl).map((p, i) => <li key={i}>{p.target}: {p.removed ? <span className="muted">taken down</span> : p.ok ? (p.url ? <a href={p.url} target="_blank" rel="noopener">{p.url}</a> : "ok") : <span style={{ color: "var(--bad)" }}>{p.error}</span>}</li>)}</ul>}
      </section>

      {a.status === "published" && <ShareKit kit={shareKit(a, profile, `${profile.appUrl}/guides/${a.slug}`)} />}

      <section className="card" aria-label="Content">
        {!editable && <p className="note warn">Published and archived guides are locked. Press &quot;Back to draft&quot; to edit; a published guide goes offline until you publish it again.</p>}
        <KeepForm id="edit" action={saveArticleAction}>
          <input type="hidden" name="id" value={a.id} />
          <fieldset disabled={!editable} style={{ border: 0, padding: 0, margin: 0 }}>
            <div className="field"><label htmlFor="title">Title</label><input id="title" name="title" defaultValue={a.title} required /></div>
            <div className="grid2">
              <div className="field"><label htmlFor="slug">URL slug</label><input id="slug" name="slug" defaultValue={a.slug} /></div>
              <div className="field"><label htmlFor="format">Page type</label><select id="format" name="format" defaultValue={a.format ?? "guide"}><option value="landing">Landing page (buyer search, short, call to action)</option><option value="guide">Guide (fuller answer)</option></select></div>
              <div className="field"><label htmlFor="category">Category</label><select id="category" name="category" defaultValue={a.category}>{CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></div>
            </div>
            <div className="field"><label htmlFor="seo_title">SEO title (max 65)</label><input id="seo_title" name="seo_title" defaultValue={a.seo_title ?? ""} /></div>
            <div className="field"><label htmlFor="meta_description">Meta description (70–160)</label><textarea id="meta_description" name="meta_description" defaultValue={a.meta_description ?? ""} style={{ minHeight: 80 }} /></div>
            <div className="field"><label htmlFor="intro">Introduction</label><textarea id="intro" name="intro" defaultValue={a.intro} /></div>
            <div className="field"><label htmlFor="body_md">Body (Markdown: ## headings, - lists, **bold**, [links](https://…))</label><textarea id="body_md" name="body_md" className="tall" defaultValue={a.body_md} /></div>
            <div className="grid2">
              <div className="field"><label htmlFor="faqs">FAQs (Q: / A:, blank line between)</label><textarea id="faqs" name="faqs" defaultValue={faqsToText(a.faqs)} style={{ minHeight: 200 }} /></div>
              <div className="field"><label htmlFor="source_urls">Sources (one https link per line)</label><textarea id="source_urls" name="source_urls" defaultValue={a.source_urls.join("\n")} style={{ minHeight: 200 }} /></div>
            </div>
            <p><label style={{ fontWeight: 400 }}><input type="checkbox" name="confirmed" defaultChecked={a.confirmed} /> I&apos;ve read this guide and the facts are right (needed to publish by hand)</label></p>
            {editable && <button className="btn">Save changes</button>}
          </fieldset>
        </KeepForm>
      </section>

      <section className="card" aria-labelledby="hist-h">
        <h2 id="hist-h">History</h2>
        <ul className="small">{history.map((h, i) => <li key={i}>{new Date(h.created_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}: <strong>{h.action}</strong>{h.note ? ` · ${h.note}` : ""}</li>)}</ul>
      </section>
    </>
  );
}
