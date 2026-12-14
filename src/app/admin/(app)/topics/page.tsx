import { Notice } from "@/components/Notice";
import { Submit } from "@/components/Submit";
import { findTopics, skip, writeTopic } from "../../actions";
import { topicIdeas } from "@/lib/articles";
import { CATEGORIES } from "@/engine/types";
import { searchIntent } from "@/engine/rbseo";
import { getFacts } from "@/lib/settings";

export const maxDuration = 300; // Vercel Hobby limit. On Pro you can use 800 (see docs/deploy.md).

export default async function Topics({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const [ideas, facts] = await Promise.all([topicIdeas(40), getFacts()]);
  const areas = facts.filter((f) => f.kind === "area").map((f) => f.label);
  const INTENT = { warm: ["published", "🔥 Buyer search → landing page"], neutral: ["", "Guide"], cold: ["", "Learning search → guide"] } as const;
  return (
    <>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1 style={{ margin: 0 }}>Topics people search for</h1>
        <form action={findTopics}><Submit pending="Asking Google…" className="btn secondary">🔄 Find new topics</Submit></form>
      </div>
      <p className="soft" style={{ marginTop: 10 }}>From Google&apos;s search suggestions (what people actually type), built from your services and areas. Buyer searches (cost, hire, best, service + town) come first and become short landing pages, following the Raza Begg SEO framework. Topics you already have a guide for are left out.</p>
      <Notice sp={sp} />
      <section className="card">
        {ideas.length === 0 ? <p className="muted">No ideas yet. Add your niche and services in Setup, then press Find new topics.</p> : (
          <ul className="clean">{ideas.map((t) => (
            <li key={t.id} className="row" style={{ justifyContent: "space-between" }}>
              <div><strong>{t.query}</strong><div className="small muted"><span className={`pill ${INTENT[searchIntent(t.query, areas)][0]}`}>{INTENT[searchIntent(t.query, areas)][1]}</span> {CATEGORIES.find((c) => c.key === t.category)?.label ?? t.category} · score {t.score}</div></div>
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
