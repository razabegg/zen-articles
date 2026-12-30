import Link from "next/link";
import { Notice } from "@/components/Notice";
import { setMode } from "../actions";
import { listArticles, lastNotice } from "@/lib/articles";
import { AUTOPILOT_LABEL, getFacts, getMode, getProfile, getTargets, type AutopilotMode } from "@/lib/settings";
import { aiChain } from "@/lib/ai";

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const [profile, facts, mode, articles, targets, notice] = await Promise.all([getProfile(), getFacts(), getMode(), listArticles(), getTargets(), lastNotice()]);
  const chain = await aiChain();
  const aiText = chain.map((e) => e.model).join(" → ");
  const steps = [
    { done: chain.length > 0, text: "Connect an AI (add OPENROUTER_API_KEY or another key in your host's environment settings)" },
    { done: !!(profile.name && profile.niche && profile.url), text: "Describe your site in Setup" },
    { done: facts.some((f) => f.kind === "service"), text: "Add your services and other verified facts in Setup" },
    { done: articles.length > 0, text: "Find topics and write your first guide" },
    { done: mode !== "off", text: "Turn on the daily autopilot (below)" },
  ];
  const published = articles.filter((a) => a.status === "published").length;
  return (
    <>
      <h1>Dashboard</h1>
      <Notice sp={sp} />
      {steps.some((s) => !s.done) && (
        <section className="card" aria-labelledby="start-h">
          <h2 id="start-h">Getting started</h2>
          <ol>{steps.map((s) => <li key={s.text} style={{ textDecoration: s.done ? "line-through" : undefined }} className={s.done ? "muted" : ""}>{s.done ? "✓ " : ""}{s.text}</li>)}</ol>
        </section>
      )}
      <section className="card" aria-labelledby="auto-h">
        <h2 id="auto-h">Daily autopilot</h2>
        <p className="soft">Every morning it picks the top search topic, writes a ~1,200-word guide from your verified facts, proofreads it, cross-checks prices, percentages, dates, phone numbers, experience and warranty claims, and links, fixes what it can by removing anything unverified, and runs the Google Axis spam check.</p>
        <form action={setMode} className="row">
          <label htmlFor="mode" className="sr-only" style={{ margin: 0 }}>Mode</label>
          <select id="mode" name="mode" defaultValue={mode} style={{ maxWidth: 340 }}>
            {(Object.keys(AUTOPILOT_LABEL) as AutopilotMode[]).map((m) => <option key={m} value={m}>{AUTOPILOT_LABEL[m].title}</option>)}
          </select>
          <button className="btn">Save</button>
        </form>
        <p className="small muted" style={{ marginTop: 10 }}>{AUTOPILOT_LABEL[mode].help}</p>
        <p className="small muted">AI: {chain.length ? aiText : "not connected"} · Publishing to: {[targets.site && "this site", targets.wordpress.on && "WordPress", targets.github.on && "GitHub"].filter(Boolean).join(", ")}{notice ? ` · Last notice: “${notice.subject}”` : ""}</p>
      </section>
      <section className="card" aria-labelledby="list-h">
        <div className="row" style={{ justifyContent: "space-between" }}><h2 id="list-h" style={{ margin: 0 }}>Guides ({published} published)</h2><Link className="btn secondary" href="/admin/articles/new">Write a guide</Link></div>
        {articles.length === 0 ? <p className="muted" style={{ marginTop: 12 }}>No guides yet. Start with <Link href="/admin/topics">Topics</Link>.</p> : (
          <div className="scroll"><table style={{ marginTop: 10 }}>
            <thead><tr><th>Title</th><th>Status</th><th>Checks</th><th>Updated</th></tr></thead>
            <tbody>{articles.map((a) => (
              <tr key={a.id}>
                <td><Link href={`/admin/articles/${a.id}`}>{a.title}</Link><div className="small muted">/{a.slug}{a.source === "autopilot" ? " · autopilot" : ""}</div></td>
                <td><span className={`pill ${a.status}`}>{a.status}</span></td>
                <td className="small">{!a.review ? "not checked" : a.review.passed ? "✓ all passed" : (() => { const n = a.review.issues.length + a.review.problems.length + (a.review.axis?.blocking ? 1 : 0); return n ? `${n} to check` : "✓ code checks · proofread skipped"; })()}</td>
                <td className="small muted">{new Date(a.updated_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
