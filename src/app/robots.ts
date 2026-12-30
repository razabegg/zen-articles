import type { MetadataRoute } from "next";
import { appAddress } from "@/lib/settings";

export default function robots(): MetadataRoute.Robots {
  const base = appAddress();
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api"] }], ...(base ? { sitemap: `${base}/sitemap.xml` } : {}) };
}
