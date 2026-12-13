import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getSetting, setSetting } from "./settings";

const COOKIE = "za_session";
const DAYS = 30;

const secret = () => process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD || "";
const mac = (v: string) => createHmac("sha256", secret()).update(v).digest("base64url");
const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

export function passwordOk(input: string): boolean {
  const pw = process.env.ADMIN_PASSWORD ?? "";
  return pw.length >= 8 && same(createHash("sha256").update(input).digest("hex"), createHash("sha256").update(pw).digest("hex"));
}

export async function startSession() {
  const exp = Date.now() + DAYS * 864e5;
  (await cookies()).set(COOKIE, `${exp}.${mac(`admin|${exp}`)}`, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: DAYS * 86400 });
}
export async function endSession() { (await cookies()).delete(COOKIE); }

export async function isAdmin(): Promise<boolean> {
  if (!secret()) return false;
  const v = (await cookies()).get(COOKIE)?.value ?? "";
  const [exp, sig] = v.split(".");
  return !!exp && !!sig && Number(exp) > Date.now() && same(sig, mac(`admin|${exp}`));
}

export async function requireAdmin() { if (!(await isAdmin())) redirect("/admin/login"); }

// ---------- API keys for agents and scripts ----------

export interface ApiKeyRow { id: string; name: string; hash: string; created: string; last4: string }
const hashKey = (k: string) => createHash("sha256").update(k).digest("hex");

export async function createApiKey(name: string): Promise<string> {
  const key = `za_${randomBytes(24).toString("base64url")}`;
  const keys = await getSetting<ApiKeyRow[]>("api_keys", []);
  keys.push({ id: randomBytes(6).toString("hex"), name: name.slice(0, 60) || "Agent", hash: hashKey(key), created: new Date().toISOString(), last4: key.slice(-4) });
  await setSetting("api_keys", keys);
  return key;
}
export async function revokeApiKey(id: string) { await setSetting("api_keys", (await getSetting<ApiKeyRow[]>("api_keys", [])).filter((k) => k.id !== id)); }

/** "Authorization: Bearer za_…" (or x-api-key). */
export async function apiKeyOk(req: Request): Promise<boolean> {
  const raw = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim() || (req.headers.get("x-api-key") ?? "").trim();
  if (!raw.startsWith("za_")) return false;
  const h = hashKey(raw);
  return (await getSetting<ApiKeyRow[]>("api_keys", [])).some((k) => same(k.hash, h));
}
