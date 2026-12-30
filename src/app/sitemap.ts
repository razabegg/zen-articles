import type { MetadataRoute } from "next";
import { listArticles } from "@/lib/articles";
import { appAddress, getProfile } from "@/lib/settings";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [p, list] = await Promise.all([getProfile().catch(() => null), listArticles("published", 5000).catch(() => [])]);
  const base = p?.appUrl || appAddress();
  return [{ url: `${base}/guides`, changeFrequency: "daily", priority: 0.8 }, ...list.map((a) => ({ url: `${base}/guides/${a.slug}`, lastModified: a.updated_at, changeFrequency: "monthly" as const, priority: 0.7 }))];
}
