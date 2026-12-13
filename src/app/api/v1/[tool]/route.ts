import { NextResponse } from "next/server";
import { apiKeyOk } from "@/lib/auth";
import { TOOLS, runTool } from "@/lib/agent-tools";

/** REST API: POST /api/v1/<tool> with a JSON body of the tool's arguments. Same tools as the MCP server. */
export const maxDuration = 300; // Vercel Hobby limit. On Pro you can use 800 (see docs/deploy.md).
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ tool: string }> }) {
  if (!(await apiKeyOk(req))) return NextResponse.json({ error: "Unauthorized: send Authorization: Bearer <API key>." }, { status: 401 });
  const { tool } = await params;
  if (!TOOLS.some((t) => t.name === tool)) return NextResponse.json({ error: `Unknown tool "${tool}". GET /openapi.json lists them.` }, { status: 404 });
  const args = await req.json().catch(() => ({}));
  try { return NextResponse.json(await runTool(tool, args)); }
  catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 400 }); }
}
