import { NextResponse } from "next/server";
import { apiKeyOk } from "@/lib/auth";
import { TOOLS, runTool } from "@/lib/agent-tools";

/**
 * Model Context Protocol server (Streamable HTTP, stateless JSON responses).
 * Connect any MCP client to https://<your-site>/api/mcp with the header "Authorization: Bearer <API key>".
 */
export const maxDuration = 300; // Vercel Hobby limit. On Pro you can use 800 (see docs/deploy.md).
export const dynamic = "force-dynamic";

const PROTOCOL = "2025-06-18";
type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };

async function handle(m: Rpc): Promise<object | null> {
  const ok = (result: unknown) => ({ jsonrpc: "2.0", id: m.id ?? null, result });
  const fail = (code: number, message: string) => ({ jsonrpc: "2.0", id: m.id ?? null, error: { code, message } });
  if (m.id === undefined) return null;                                   // notifications (e.g. notifications/initialized) get no reply
  switch (m.method) {
    case "initialize":
      return ok({ protocolVersion: typeof m.params?.protocolVersion === "string" ? m.params.protocolVersion : PROTOCOL, capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "zen-articles", title: "Zen Articles", version: "1.0.0" },
        instructions: "Write SEO guides from the business's verified facts. Start with get_site and list_facts. write_article drafts and checks a guide; publish_article publishes only when every code check is clean. Never add facts the owner hasn't confirmed." });
    case "ping": return ok({});
    case "tools/list": return ok({ tools: TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.input })) });
    case "tools/call": {
      const name = String(m.params?.name ?? "");
      if (!TOOLS.some((t) => t.name === name)) return fail(-32602, `Unknown tool "${name}".`);
      try {
        const out = await runTool(name, m.params?.arguments);
        return ok({ content: [{ type: "text", text: JSON.stringify(out, null, 2) }], structuredContent: out as object, isError: false });
      } catch (e) {
        return ok({ content: [{ type: "text", text: (e as Error).message }], isError: true });
      }
    }
    default: return fail(-32601, `Method not found: ${m.method}`);
  }
}

export async function POST(req: Request) {
  if (!(await apiKeyOk(req))) return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Unauthorized: send Authorization: Bearer <API key> (create one in Admin → AI agents)." } }, { status: 401 });
  let body: Rpc | Rpc[];
  try { body = await req.json(); } catch { return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400 }); }
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map(handle))).filter(Boolean);
    return out.length ? NextResponse.json(out) : new NextResponse(null, { status: 202 });
  }
  const out = await handle(body);
  return out ? NextResponse.json(out, { headers: { "MCP-Protocol-Version": PROTOCOL } }) : new NextResponse(null, { status: 202 });
}

export async function GET() {
  return NextResponse.json({ error: "This MCP server answers POST requests (Streamable HTTP, no server-sent events)." }, { status: 405, headers: { Allow: "POST" } });
}
