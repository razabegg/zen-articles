import { Notice } from "@/components/Notice";
import { Submit } from "@/components/Submit";
import { findTopics, skip, writeTopic } from "../../actions";
import { topicIdeas } from "@/lib/articles";
import { CATEGORIES } from "@/engine/types";

export const maxDuration = 300; // Vercel Hobby limit. On Pro you can use 800 (see docs/deploy.md).

export default async function Topics({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ideas = await topicIdeas(40);
  return (
    <>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1 style={{ margin: 0 }}>Topics people search for</h1>
        <form action={findTopics}><Submit pending="Asking Google…" className="btn secondary">🔄 Find new topics</Submit></form>
      </div>
      <p className="soft" style={{ marginTop: 10 }}>From Google&apos;s search suggestions (what people actually type), built from your services and areas, best first. Topics you already have a guide for are left out.</p>
      <Notice sp={sp} />
      <section className="card">
        {ideas.length === 0 ? <p className="muted">No ideas yet. Add your niche and services in Setup, then press Find new topics.</p> : (
          <ul className="clean">{ideas.map((t) => (
            <li key={t.id} className="row" style={{ justifyContent: "space-between" }}>
              <div><strong>{t.query}</strong><div className="small muted">{CATEGORIES.find((c) => c.key === t.category)?.label ?? t.category} · score {t.score}</div></div>
              <div className="row">
                <form action={writeTopic}><input type="hidden" name="id" value={t.id} /><Submit pending="Writing (2–8 min)…">Write it</Submit></form>
                <form action={skip}><input type="hidden" name="id" value={t.id} /><button className="btn secondary">Skip</button></form>
              </div>
            </li>))}</ul>
        )}
      </section>
    </>
  );
}
