import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { runDailyArticle } from "@/lib/articles";

export const maxDuration = 300; // Vercel Hobby limit. On Pro you can use 800 (see docs/deploy.md).
export const dynamic = "force-dynamic";

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? ""), want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Vercel Cron calls this 3 times each morning; only the first successful run of the day writes a guide. */
export async function GET(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await runDailyArticle().catch((e) => ({ status: `error: ${(e as Error).message}` })));
}
export const POST = GET;
