import "server-only";
import { randomBytes } from "node:crypto";
import { appAddress, getSetting, setSetting } from "./settings";

/** This site's IndexNow key (made once). Served at /<key>.txt through a rewrite in next.config.ts. */
export async function indexNowKey(): Promise<string> {
  let k = await getSetting<string>("indexnow_key", "");
  if (!/^[a-f0-9]{32}$/.test(k)) { k = randomBytes(16).toString("hex"); await setSetting("indexnow_key", k); }
  return k;
}

/**
 * Tell Bing, Yandex, Seznam and other IndexNow engines that pages changed, so they're crawled in minutes rather than
 * weeks. Bing's index also feeds several AI answer engines. Only for pages this app serves itself (SITE_URL).
 */
export async function pingIndexNow(urls: string[], siteUrl: string): Promise<boolean> {
  const self = process.env.SITE_URL ? appAddress() : "";
  if (!self || !siteUrl || new URL(self).host !== new URL(siteUrl).host || process.env.INDEXNOW === "off") return false;
  const key = await indexNowKey();
  const r = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" }, signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({ host: new URL(self).host, key, keyLocation: `${self}/${key}.txt`, urlList: urls.slice(0, 100) }),
  });
  return r.ok || r.status === 202;
}
