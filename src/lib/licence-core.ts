/**
 * Zen Articles lifetime licence keys. A key is a signed note ("ZA1.<payload>.<signature>") made with the seller's
 * private key; this public key checks it offline. Nothing is sent anywhere. Pure functions (Node crypto only).
 */
import { createPrivateKey, createPublicKey, sign, verify } from "node:crypto";

export const LICENCE_PUBLIC_KEY = "MCowBQYDK2VwAyEASrEfhomSK76VujfPItoBwDVwmKXhrf2BbnIqKqgxlus=";
export const BUY_URL = "https://github.com/razabegg/zen-articles#licence";

export interface Licence { email: string; issued: string; id: string }

const b64u = (b: Buffer) => b.toString("base64url");

export function verifyLicence(key: string | null | undefined, publicKeyB64 = LICENCE_PUBLIC_KEY): Licence | null {
  const m = (key ?? "").trim().match(/^ZA1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/);
  if (!m) return null;
  try {
    const pub = createPublicKey({ key: Buffer.from(publicKeyB64, "base64"), format: "der", type: "spki" });
    if (!verify(null, Buffer.from(m[1]), pub, Buffer.from(m[2], "base64url"))) return null;
    const p = JSON.parse(Buffer.from(m[1], "base64url").toString("utf8"));
    return typeof p.e === "string" && typeof p.i === "string" ? { email: p.e, issued: p.i, id: String(p.n ?? "") } : null;
  } catch { return null; }
}

/** Used only by the seller (scripts/licence-issue.ts or the checkout thank-you page). */
export function issueLicence(email: string, privateKeyB64: string, id = "", issued = new Date()): string {
  const payload = b64u(Buffer.from(JSON.stringify({ e: email.trim().toLowerCase(), i: issued.toISOString().slice(0, 10), n: id })));
  const priv = createPrivateKey({ key: Buffer.from(privateKeyB64, "base64"), format: "der", type: "pkcs8" });
  return `ZA1.${payload}.${b64u(sign(null, Buffer.from(payload), priv))}`;
}

/** The parts of a Stripe checkout session (with line items and products expanded) that decide whether a key is due. */
export interface PaidSession {
  livemode?: boolean; payment_status?: string; created?: number; customer_details?: { email?: string | null } | null;
  line_items?: { data?: { price?: { product?: string | { id?: string; name?: string } | null } | null }[] };
}
export type LicenceDue = { due: true; email: string } | { due: false; reason: "other_product" | "unpaid" | "test" };

/**
 * A key is made only for a finished, live payment for Zen Articles. Keys never expire, so a test-card payment or a purchase
 * of something else sold from the same Stripe account must not produce one. With no product ID set, the name decides.
 */
export function licenceDue(s: PaidSession, productId = ""): LicenceDue {
  const ours = (s.line_items?.data ?? []).some(({ price }) => {
    const p = price?.product;
    if (!p) return false;
    const { id, name } = typeof p === "string" ? { id: p, name: "" } : p;
    return productId ? id === productId : /^zen articles\b/i.test(name ?? "");
  });
  if (!ours) return { due: false, reason: "other_product" };
  const email = s.customer_details?.email;
  if (s.payment_status !== "paid" || !email) return { due: false, reason: "unpaid" };
  return s.livemode === true ? { due: true, email } : { due: false, reason: "test" };
}
