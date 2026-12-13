import { TOOLS } from "@/lib/agent-tools";
import { getProfile } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** Plain-text map for AI assistants and agents. */
export async function GET(req: Request) {
  const p = await getProfile().catch(() => null);
  const base = (p?.url || process.env.SITE_URL || new URL(req.url).origin).replace(/\/$/, "");
  const text = `# ${p?.name || "Zen Articles site"}
> ${p?.niche ? `Guides about ${p.niche}${p.location ? ` in ${p.location}` : ""}.` : "Guides written from verified facts."}

## Guides
- [All guides](${base}/guides)
- [Sitemap](${base}/sitemap.xml)

## For AI agents (requires an API key from the site owner)
- MCP server: ${base}/api/mcp (Streamable HTTP, Authorization: Bearer <key>)
- REST API: POST ${base}/api/v1/<tool> with JSON arguments
- OpenAPI: ${base}/openapi.json

Tools:
${TOOLS.map((t) => `- ${t.name}: ${t.description}`).join("\n")}
`;
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
