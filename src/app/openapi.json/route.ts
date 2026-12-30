import { NextResponse } from "next/server";
import { TOOLS } from "@/lib/agent-tools";
import { appAddress } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** OpenAPI 3.1 description of the REST API, for GPT Actions, Grok, LangChain, n8n and other tools. */
export function GET(req: Request) {
  const base = appAddress() || new URL(req.url).origin;
  const paths = Object.fromEntries(TOOLS.map((t) => [`/api/v1/${t.name}`, { post: {
    operationId: t.name, summary: t.description.split(". ")[0], description: t.description,
    requestBody: { required: false, content: { "application/json": { schema: t.input } } },
    responses: { "200": { description: "Result", content: { "application/json": { schema: { type: "object" } } } }, "400": { description: "Error" }, "401": { description: "Missing or wrong API key" } },
  } }]));
  return NextResponse.json({ openapi: "3.1.0", info: { title: "Zen Articles API", version: "1.0.0", description: "Write, check and publish SEO guides from a business's verified facts." },
    servers: [{ url: base }], security: [{ bearer: [] }], components: { securitySchemes: { bearer: { type: "http", scheme: "bearer", description: "API key from Admin → AI agents" } } }, paths });
}
