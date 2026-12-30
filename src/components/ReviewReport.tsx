import type { Review } from "@/engine/factcheck";
import type { AxisReport } from "@/engine/axis";

const KIND: Record<string, string> = { amount: "💲 Price", percent: "％ Percentage", date: "📅 Date", phone: "📞 Phone", claim: "🏷️ Claim", link: "🔗 Link", guide: "📄 Guide link" };

export function ReviewReport({ r }: { r: Review }) {
  const when = new Date(r.ranAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
  return (
    <div className={`note ${r.passed ? "ok" : "warn"}`}>
      <p style={{ fontWeight: 700 }}>{r.passed ? "✓ Proofread, and every figure and link we can check matches your facts" : "Automatic check: things to confirm"} <span className="small" style={{ fontWeight: 400 }}>· {r.source} · {when}{r.topic ? ` · “${r.topic}”` : ""}</span></p>
      <p className="small">Proofread: {r.proofread.ok ? `${r.proofread.changes.length} fixes${r.proofread.removed.length ? `, ${r.proofread.removed.length} unsupported claims removed` : ""}` : `not done: ${r.proofread.error ?? "no answer"}`}</p>
      {r.humanizer && <p className="small">Humanizer: {r.humanizer.fixes.length ? `fixed (${r.humanizer.fixes.join("; ")})` : "no fixes needed"}{r.humanizer.tells.length > 0 && <> · reword: {r.humanizer.tells.join("; ")}</>}</p>}
      {r.corrections && r.corrections.length > 0 && <details><summary className="small">Fixed automatically after the cross-check ({r.corrections.length})</summary><ul className="small">{r.corrections.map((c, i) => <li key={i}>{c}</li>)}</ul></details>}
      {r.issues.length > 0 && <><p className="small" style={{ fontWeight: 700, marginTop: 8 }}>Not in your verified facts:</p><ul className="small">{r.issues.map((i, n) => <li key={n}>{KIND[i.kind] ?? i.kind}: {i.text}. {i.detail}</li>)}</ul></>}
      {r.problems.length > 0 && <><p className="small" style={{ fontWeight: 700, marginTop: 8 }}>Before publishing:</p><ul className="small">{r.problems.map((p) => <li key={p}>{p}</li>)}</ul></>}
    </div>
  );
}

export function AxisCard({ r }: { r: AxisReport }) {
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <p style={{ fontWeight: 700 }}>Google Axis: {r.findings.length ? `${r.blocking ? "blocked" : "no blockers"}, ${r.findings.length} finding${r.findings.length > 1 ? "s" : ""}` : "clear ✓"} <span className="small muted" style={{ fontWeight: 400 }}>· {r.totalFacts} specific facts, {r.uniqueFacts} found in no other guide</span></p>
      {r.findings.length > 0 && <ul className="small">{r.findings.map((f, i) => <li key={i}><span className={`pill ${f.level === "critical" || f.level === "high" ? "" : "draft"}`}>{f.level}</span> <strong>{f.rule}.</strong> {f.detail} <span className="muted">Fix: {f.fix}</span></li>)}</ul>}
      <p className="small muted" style={{ margin: 0 }}>Google&apos;s spam and helpful-content rules, checked in code: duplicates, copied sentences, novelty, unsourced claims, promises, pace and AI-sounding phrasing. Critical and High findings block publishing.</p>
    </div>
  );
}

export function SeoCard({ r }: { r: import("@/engine/rbseo").SeoReport }) {
  const color = r.score >= 85 ? "var(--ok)" : r.score >= 60 ? "var(--warn)" : "var(--bad)";
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <p style={{ fontWeight: 700 }}>Raza Begg SEO: <span style={{ color }}>{r.score}/100</span> <span className="small muted" style={{ fontWeight: 400 }}>· {r.format === "landing" ? "conversion landing page" : "guide"} · {r.intent === "warm" ? "🔥 buyer search" : r.intent === "cold" ? "learning search" : "neutral search"}</span></p>
      {r.findings.length > 0 && <ul className="small">{r.findings.map((f, i) => <li key={i}><span className={`pill ${f.level === "high" ? "" : "draft"}`}>{f.level}</span> <strong>{f.rule}.</strong> {f.detail} <span className="muted">Fix: {f.fix}</span></li>)}</ul>}
      {r.passed.length > 0 && <details><summary className="small">Passed ({r.passed.length})</summary><p className="small soft">✓ {r.passed.join(" · ")}</p></details>}
      <p className="small muted" style={{ margin: 0 }}>Conversion-first SEO, AEO and GEO: warm searchers, the searcher&apos;s exact words, answer first, short pages for buyers, one clear next step, quick answers for AI engines. High findings block publishing.</p>
    </div>
  );
}
