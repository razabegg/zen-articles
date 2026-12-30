import { login } from "../actions";
import DisplayControls from "@/components/DisplayControls";
import { Notice } from "@/components/Notice";

export const metadata = { title: "Sign in · Zen Articles", robots: { index: false } };

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return (
    <>
    <main className="wrap narrow" style={{ maxWidth: 440, paddingTop: 80 }}>
      <div className="card">
        <h1>Zen Articles</h1>
        <p className="soft">Sign in with the ADMIN_PASSWORD you set when you deployed.</p>
        <Notice sp={sp} />
        <form action={login}>
          <div className="field"><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required /></div>
          <button className="btn">Sign in</button>
        </form>
      </div>
    </main>
    <DisplayControls floating />
    </>
  );
}
