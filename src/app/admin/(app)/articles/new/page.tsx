import { KeepForm } from "@/components/KeepForm";
import { Notice } from "@/components/Notice";
import { Submit } from "@/components/Submit";
import { importDraft, writeCustom } from "../../../actions";
import { CATEGORIES } from "@/engine/types";

export const maxDuration = 300; // Vercel Hobby limit. On Pro you can use 800 (see docs/deploy.md).

export default async function NewArticle({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return (
    <>
      <h1>Write a guide</h1>
      <Notice sp={sp} />
      <section className="card">
        <h2>From a search phrase</h2>
        <KeepForm action={writeCustom}>
          <div className="field"><label htmlFor="topic">What would someone type into Google?</label><input id="topic" name="topic" required placeholder="how much does a roof inspection cost in plano" /></div>
          <div className="field"><label htmlFor="category">Category</label><select id="category" name="category">{CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></div>
          <Submit pending="Writing, proofreading and checking (2–8 min)…">Write it</Submit>
        </KeepForm>
      </section>
      <section className="card">
        <h2>Paste a draft</h2>
        <p className="soft small">Markdown starting with &quot;# Title&quot;, or the JSON format the prompts use. It&apos;s saved as a draft; then press Proofread &amp; check.</p>
        <KeepForm action={importDraft}>
          <div className="field"><label htmlFor="draft">Draft</label><textarea id="draft" name="draft" className="tall" required /></div>
          <button className="btn">Save draft</button>
        </KeepForm>
      </section>
    </>
  );
}
