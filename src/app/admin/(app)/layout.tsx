import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { currentLicence } from "@/lib/licence";
import { BUY_URL } from "@/lib/licence-core";
import DisplayControls from "@/components/DisplayControls";
import { logout } from "../actions";

export const metadata = { title: "Zen Articles", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const licence = await currentLicence().catch(() => null);
  return (
    <>
      {!licence && <div className="banner">Unlicensed copy. <a href={BUY_URL} target="_blank" rel="noopener">Get a lifetime licence</a>, then paste the key in Setup.</div>}
      <nav className="admin" aria-label="Admin">
        <Link className="brand" href="/admin">🪷 Zen Articles</Link>
        <Link href="/admin">Dashboard</Link>
        <Link href="/admin/topics">Topics</Link>
        <Link href="/admin/articles/new">Write</Link>
        <Link href="/admin/setup">Setup</Link>
        <Link href="/admin/agents">AI agents</Link>
        <Link href="/guides" target="_blank">View guides ↗</Link>
        <div className="nav-end">
          <DisplayControls />
          <form action={logout}><button className="btn secondary display-toggle">Sign out</button></form>
        </div>
      </nav>
      <main className="wrap">{children}</main>
    </>
  );
}
