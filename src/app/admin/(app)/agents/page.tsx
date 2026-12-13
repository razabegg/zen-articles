import { headers } from "next/headers";
import { NewKeyForm } from "@/components/NewKeyForm";
import { deleteApiKey } from "../../actions";
import { getSetting, getProfile } from "@/lib/settings";
import type { ApiKeyRow } from "@/lib/auth";
import { TOOLS } from "@/lib/agent-tools";

export default async function Agents() {
  const [keys, p, h] = await Promise.all([getSetting<ApiKeyRow[]>("api_keys", []), getProfile(), headers()]);
  const base = (p.url || process.env.SITE_URL || `https://${h.get("host")}`).replace(/\/$/, "");
  const mcp = `${base}/api/mcp`;
  const desktop = JSON.stringify({ mcpServers: { "zen-articles": { command: "npx", args: ["-y", "mcp-remote", mcp, "--header", "Authorization: Bearer ${ZEN_KEY}"], env: { ZEN_KEY: "za_your_key_here" } } } }, null, 2);
  return (
    <>
      <h1>AI agents</h1>
      <p className="soft">Let Claude, ChatGPT, Cursor, Grok or your own agent find topics, write guides, check them and publish, using the same safety checks as the dashboard. An agent can only publish a guide that passes every code check.</p>

      <section className="card" aria-labelledby="keys-h">
        <h2 id="keys-h">API keys</h2>
        <NewKeyForm />
        {keys.length > 0 && <ul className="clean" style={{ marginTop: 12 }}>{keys.map((k) => (
          <li key={k.id} className="row" style={{ justifyContent: "space-between" }}>
            <span><strong>{k.name}</strong> <span className="muted small">…{k.last4} · created {new Date(k.created).toLocaleDateString("en-US")}</span></span>
            <form action={deleteApiKey}><input type="hidden" name="id" value={k.id} /><button className="btn danger" style={{ minHeight: 34 }}>Revoke</button></form>
          </li>))}</ul>}
      </section>

      <section className="card" aria-labelledby="mcp-h">
        <h2 id="mcp-h">Connect with MCP</h2>
        <p>MCP server address: <code>{mcp}</code><br />Header: <code>Authorization: Bearer za_…</code></p>
        <details open><summary>Claude Code</summary><pre className="key">{`claude mcp add --transport http zen-articles ${mcp} --header "Authorization: Bearer za_your_key_here"`}</pre></details>
        <details><summary>Claude Desktop (claude_desktop_config.json)</summary><pre className="key">{desktop}</pre></details>
        <details><summary>Cursor (.cursor/mcp.json)</summary><pre className="key">{JSON.stringify({ mcpServers: { "zen-articles": { url: mcp, headers: { Authorization: "Bearer za_your_key_here" } } } }, null, 2)}</pre></details>
        <details><summary>ChatGPT, Claude.ai and other apps with custom connectors</summary><p className="small">Add a custom MCP connector with the server address above and the Authorization header, if the app lets you set headers. Otherwise use the REST API below (for example as a GPT Action).</p></details>
      </section>

      <section className="card" aria-labelledby="rest-h">
        <h2 id="rest-h">REST API and OpenAPI</h2>
        <p>Every tool is also <code>POST {base}/api/v1/&lt;tool&gt;</code> with a JSON body. The full description is at <a href="/openapi.json" target="_blank">/openapi.json</a>; import it into GPT Actions, n8n, Make, Zapier, LangChain or any agent framework.</p>
        <pre className="key">{`curl -X POST ${base}/api/v1/write_article \\\n  -H "Authorization: Bearer za_your_key_here" -H "Content-Type: application/json" \\\n  -d '{"topic":"how much does a roof inspection cost"}'`}</pre>
      </section>

      <section className="card" aria-labelledby="tools-h">
        <h2 id="tools-h">Tools ({TOOLS.length})</h2>
        <ul className="small">{TOOLS.map((t) => <li key={t.name}><code>{t.name}</code>: {t.description}</li>)}</ul>
      </section>
    </>
  );
}
