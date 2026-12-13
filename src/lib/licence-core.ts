/**
 * Zen Articles lifetime licence keys. A key is a signed note ("ZA1.<payload>.<signature>") made with the seller's
 * private key; this public key checks it offline. Nothing is sent anywhere. Pure functions (Node crypto only).
 */
import { createPrivateKey, createPublicKey, sign, verify } from "node:crypto";

export const LICENCE_PUBLIC_KEY = "MCowBQYDK2VwAyEATiE/hbfazzTzZUHtQOfamsKZksp89s8xyoIQgWztvJ0=";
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
