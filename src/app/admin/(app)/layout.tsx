import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { currentLicence } from "@/lib/licence";
import { BUY_URL } from "@/lib/licence-core";
import { logout } from "../actions";

export const metadata = { title: "Zen Articles", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const licence = await currentLicence().catch(() => null);
  return (
    <>
      {!licence && <div className="banner">Unlicensed copy. <a href={BUY_URL} target="_blank" rel="noopener">Get a lifetime licence for $1</a>, then paste the key in Setup.</div>}
      <nav className="admin" aria-label="Admin">
        <Link className="brand" href="/admin">🪷 Zen Articles</Link>
        <Link href="/admin">Dashboard</Link>
        <Link href="/admin/topics">Topics</Link>
        <Link href="/admin/articles/new">Write</Link>
        <Link href="/admin/setup">Setup</Link>
        <Link href="/admin/agents">AI agents</Link>
        <Link href="/guides" target="_blank">View guides ↗</Link>
        <form action={logout} style={{ marginLeft: "auto" }}><button className="btn secondary" style={{ minHeight: 36 }}>Sign out</button></form>
      </nav>
      <main className="wrap">{children}</main>
    </>
  );
}
