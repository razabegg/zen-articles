import "server-only";
import { q } from "./db";
import { EMPTY_PROFILE, type Fact, type SiteProfile } from "@/engine/types";

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const r = await q<{ value: T }>("SELECT value FROM za_settings WHERE key = $1", [key]);
  return r[0]?.value ?? fallback;
}
export async function setSetting(key: string, value: unknown): Promise<void> {
  await q("INSERT INTO za_settings(key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()", [key, JSON.stringify(value)]);
}

/**
 * The address of this app, used for its own links: guide pages, canonical URLs, sitemap, approval emails and the agent API.
 * SITE_URL decides. Without it, Vercel's own record of the app's domain is used; the main website from Setup is the last resort,
 * because the guides usually don't live there.
 */
export function appAddress(mainSite = "", env: Record<string, string | undefined> = process.env): string {
  const a = (env.SITE_URL || env.VERCEL_PROJECT_PRODUCTION_URL || mainSite || "").trim().replace(/\/+$/, "");
  return a && !/^https?:\/\//i.test(a) ? `https://${a}` : a;
}

export async function getProfile(): Promise<SiteProfile> {
  const p = await getSetting<Partial<SiteProfile>>("profile", {});
  const url = (p.url || process.env.SITE_URL || "").replace(/\/$/, "");
  return { ...EMPTY_PROFILE, ...p, url, appUrl: appAddress(p.url) };
}

export async function getFacts(): Promise<(Fact & { id: string })[]> {
  return (await q<{ id: string; kind: Fact["kind"]; label: string; value: string; url: string | null }>("SELECT id::text, kind, label, value, url FROM za_facts ORDER BY kind, id")).map((f) => ({ ...f }));
}

export type AutopilotMode = "off" | "draft" | "publish";
export const AUTOPILOT_LABEL: Record<AutopilotMode, { title: string; help: string }> = {
  off: { title: "Off", help: "No daily guide. You can still write one from a topic any time." },
  draft: { title: "Write one a day, I approve", help: "Every morning a guide is written, proofread, cross-checked and self-corrected, then waits for you." },
  publish: { title: "Write and publish one a day", help: "Same checks. If every code check is clean after self-correction, it publishes by itself. Otherwise it waits for you." },
};
export const getMode = () => getSetting<AutopilotMode>("autopilot_mode", "off");

/** Where finished guides go. "site" = this app's own /guides pages. */
export interface PublishTargets {
  site: boolean;
  wordpress: { on: boolean; url: string; user: string; status: "publish" | "draft" };
  github: { on: boolean; repo: string; branch: string; dir: string };
}
export const DEFAULT_TARGETS: PublishTargets = { site: true, wordpress: { on: false, url: "", user: "", status: "publish" }, github: { on: false, repo: "", branch: "main", dir: "content/guides" } };
export const getTargets = async () => ({ ...DEFAULT_TARGETS, ...(await getSetting<Partial<PublishTargets>>("targets", {})) }) as PublishTargets;
