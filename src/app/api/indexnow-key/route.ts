import { indexNowKey } from "@/lib/indexnow";

export const dynamic = "force-dynamic";

/** Answers /<key>.txt (see next.config.ts) with the key itself, which is how IndexNow confirms the site is ours. */
export async function GET(req: Request) {
  const asked = new URL(req.url).searchParams.get("k") ?? "";
  const key = await indexNowKey();
  return asked === key ? new Response(key, { headers: { "Content-Type": "text/plain; charset=utf-8" } }) : new Response("Not found", { status: 404 });
}
