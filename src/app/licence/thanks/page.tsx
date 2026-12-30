import type { Metadata } from "next";
import { issueLicence, licenceDue, type PaidSession } from "@/lib/licence-core";

export const metadata: Metadata = { title: "Your Zen Articles licence", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * Seller only. Stripe's payment link sends buyers here with ?session_id={CHECKOUT_SESSION_ID}. When this deployment has
 * STRIPE_SECRET_KEY and LICENCE_PRIVATE_KEY, it confirms the payment with Stripe and shows the buyer their key.
 * Only a live payment for the Zen Articles product gets a key (STRIPE_PRODUCT_ID, or a product named "Zen Articles…").
 * On every other copy of Zen Articles those settings are absent and this page does nothing.
 */
async function keyFor(sessionId: string): Promise<{ key?: string; email?: string; error?: string }> {
  const sk = process.env.STRIPE_SECRET_KEY, priv = process.env.LICENCE_PRIVATE_KEY;
  if (!sk || !priv) return { error: "Licences aren't sold from this copy of Zen Articles." };
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId)) return { error: "This link is incomplete. Use the link from your Stripe receipt, or reply to the receipt email." };
  const r = await fetch(`https://api.stripe.com/v1/checkout/sessions/${sessionId}?expand[]=line_items.data.price.product`, { headers: { Authorization: `Bearer ${sk}` }, cache: "no-store" });
  if (!r.ok) return { error: "We couldn't find that purchase. Reply to your Stripe receipt and we'll send your key." };
  const s = await r.json() as PaidSession;
  const due = licenceDue(s, process.env.STRIPE_PRODUCT_ID?.trim());
  if (!due.due) return { error: {
    other_product: "That purchase wasn't for Zen Articles, so there's no licence key for it. If that's wrong, reply to your Stripe receipt.",
    unpaid: "That payment isn't complete yet. Refresh this page in a minute.",
    test: "Test payment received. Checkout works, but licence keys are only made for live payments.",
  }[due.reason] };
  const { email } = due;
  return { key: issueLicence(email, priv, sessionId, new Date((s.created ?? Date.now() / 1000) * 1000)), email };
}

export default async function Thanks({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  const r = await keyFor((await searchParams).session_id ?? "");
  return (
    <main className="wrap narrow" style={{ paddingTop: 60 }}>
      <div className="card">
        <h1>{r.key ? "Thank you! Here's your licence" : "Zen Articles licence"}</h1>
        {r.key ? <>
          <p>Lifetime licence for <strong>{r.email}</strong>. Copy the key below into <strong>Admin → Setup → Licence</strong> on each of your Zen Articles sites. Keep it somewhere safe; this page works again from the same link.</p>
          <pre className="key">{r.key}</pre>
        </> : <p>{r.error}</p>}
      </div>
    </main>
  );
}
