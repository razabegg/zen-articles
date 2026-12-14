# AI agents: MCP server, REST API and OpenAPI

Zen Articles is built to be run by AI agents as easily as by people. Every action in the admin area is a tool, and agents get **the same guard rails**: they can only publish a guide that passes every code check.

<img src="images/agents.png" alt="AI agents page with API key form and connection instructions" width="760">

## 1. Create an API key

**Admin → AI agents → Create API key.** Copy it (it starts with `za_`); it's shown once. Revoke it there any time. Keys are stored hashed.

## 2. Connect

### MCP (Claude, Cursor, and any MCP client)

The server speaks the [Model Context Protocol](https://modelcontextprotocol.io) over Streamable HTTP at:

```
https://YOUR-SITE/api/mcp
Authorization: Bearer za_YOUR_KEY
```

**Claude Code**

```bash
claude mcp add --transport http zen-articles https://YOUR-SITE/api/mcp --header "Authorization: Bearer za_YOUR_KEY"
```

**Cursor** (`.cursor/mcp.json`)

```json
{ "mcpServers": { "zen-articles": { "url": "https://YOUR-SITE/api/mcp", "headers": { "Authorization": "Bearer za_YOUR_KEY" } } } }
```

**Claude Desktop** (`claude_desktop_config.json`, through the `mcp-remote` bridge)

```json
{
  "mcpServers": {
    "zen-articles": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://YOUR-SITE/api/mcp", "--header", "Authorization: Bearer ${ZEN_KEY}"],
      "env": { "ZEN_KEY": "za_YOUR_KEY" }
    }
  }
}
```

**ChatGPT, Claude.ai and other apps with custom connectors**: add a custom MCP connector with the address above if the app lets you set an Authorization header. Otherwise use the REST API (for example as a GPT Action with `/openapi.json`).

### REST API

Every tool is `POST /api/v1/<tool>` with a JSON body:

```bash
curl -X POST https://YOUR-SITE/api/v1/write_article \
  -H "Authorization: Bearer za_YOUR_KEY" -H "Content-Type: application/json" \
  -d '{"topic":"how much does a roof inspection cost in plano"}'
```

### OpenAPI

`https://YOUR-SITE/openapi.json` describes every tool. Import it into GPT Actions, Grok and other function-calling setups, n8n, Make, Zapier, LangChain, CrewAI, the OpenAI Agents SDK or any HTTP client.

### llms.txt

`https://YOUR-SITE/llms.txt` is a plain-text map of the site and the agent endpoints.

## Tools

| Tool | What it does |
|---|---|
| `get_site` | Profile, fact counts, AI connection, publishing targets, autopilot mode. Call first. |
| `list_facts` | Every verified fact. |
| `add_fact` | Add a fact (`service`, `area`, `price`, `phone`, `fact`, `source`). Only facts the owner confirmed. |
| `delete_fact` | Remove a fact. |
| `find_topics` | Ask Google's suggestions for new topic ideas. |
| `list_topics` | Unwritten ideas, best first. |
| `write_article` | Draft, proofread, Humanizer, cross-check, self-correct, Axis and SEO audit. Buyer searches become landing pages (or pass `format`). Saves a draft. 1–5 minutes. |
| `import_draft` | Save a draft the agent wrote itself. |
| `list_articles` | Guides, optionally by status. |
| `get_article` | One guide in full, with its check report. |
| `update_article` | Edit a draft (only the fields you pass). |
| `check_article` | Re-run the full review on a draft and save the corrected text. |
| `seo_audit` | Raza Begg SEO checklist: intent, page type, search-word match, answer first, call to action, FAQs, internal links. |
| `get_share_kit` | Reddit, X, LinkedIn, YouTube Short and Medium drafts for a published page (post by hand). |
| `publish_article` | Publish to every target. **Refused, with reasons, unless every code check is clean.** |
| `set_article_status` | Back to draft, or archive. |
| `set_autopilot` | `off`, `draft` or `publish`. |

## A good agent loop

```
get_site → list_topics (or find_topics) → write_article → read review
  → if review.issues or review.problems: update_article → check_article
  → publish_article → if refused: fix the listed problems and try again
```

Tell your agent: *"Never add facts the business owner hasn't confirmed. If a guide needs a fact that isn't there, ask me."*

## Long-running calls

`write_article` and `check_article` call your AI and can take a few minutes. Give your client a generous timeout (5 minutes or more). The server allows up to 300 seconds per request on Vercel's free plan, or 800 on Pro (see [deploy.md](deploy.md#6-optional-give-the-ai-more-time-vercel-pro)).
