import Link from "next/link";
import type { Metadata } from "next";
import { listArticles } from "@/lib/articles";
import { getProfile } from "@/lib/settings";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const p = await getProfile().catch(() => null);
  return { title: `Guides${p?.name ? ` · ${p.name}` : ""}`, description: p?.niche ? `Practical guides about ${p.niche}${p.location ? ` in ${p.location}` : ""}.` : "Practical guides.", alternates: { canonical: p?.appUrl ? `${p.appUrl}/guides` : undefined } };
}

export default async function Guides() {
  const [p, list] = await Promise.all([getProfile().catch(() => null), listArticles("published", 500).catch(() => [])]);
  return (
    <main className="wrap narrow">
      <p className="small muted"><Link href={p?.url || "/"}>{p?.name || "Home"}</Link></p>
      <h1>Guides{p?.niche ? ` about ${p.niche}` : ""}</h1>
      {list.length === 0 ? <p className="muted">No guides yet.</p> : (
        <ul className="clean">{list.map((a) => (
          <li key={a.id}><Link href={`/guides/${a.slug}`} style={{ fontWeight: 700, fontSize: "1.1rem" }}>{a.title}</Link>
            {a.meta_description && <p className="soft" style={{ margin: "4px 0 0" }}>{a.meta_description}</p>}</li>))}</ul>
      )}
    </main>
  );
}
