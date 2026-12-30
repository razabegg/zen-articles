<div align="center">

# 🪷 Zen Articles

**Daily SEO pages written from *your* verified facts: landing pages for buyers, guides for researchers. Drafted, proofread, cross-checked, self-corrected and published to your site.**

Prices, percentages, dates, phone numbers, experience and warranty claims, and links are checked in code against what you've confirmed is true.
Anything it can't verify is taken out before it goes live. Your AI key, your site, one-time licence.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Frazabegg%2Fzen-articles&env=DATABASE_URL,ADMIN_PASSWORD,CRON_SECRET,OPENROUTER_API_KEY,SITE_URL&envDescription=Postgres%20URL%2C%20an%20admin%20password%2C%20a%20random%20cron%20secret%2C%20your%20AI%20key%20and%20your%20site%20address&envLink=https%3A%2F%2Fgithub.com%2Frazabegg%2Fzen-articles%2Fblob%2Fmain%2Fdocs%2Fdeploy.md&project-name=zen-articles)

[Quick start](#quick-start) · [**Start here: step by step**](docs/getting-started.md) · [How it works](docs/how-it-works.md) · [Raza Begg SEO](docs/raza-begg-seo.md) · [Publish to WordPress or GitHub](docs/publishing.md) · [AI agents (MCP)](docs/agents.md) · [Rank and rent](docs/rank-and-rent.md) · [FAQ](docs/faq.md)

<img src="docs/images/dashboard.png" alt="Zen Articles dashboard: daily autopilot setting and a list of guides with their check results" width="860">

</div>

---

## Why Zen Articles

Most AI writers produce fluent text and leave you to find the made-up numbers. Zen Articles starts from the other end: **you tell it what's true, and it refuses to publish anything else.**

| | Typical AI article writer | Zen Articles |
|---|---|---|
| Where facts come from | The model's memory | Your verified facts (services, areas, prices, phone, sources) |
| Made-up prices, dates, phone numbers | You have to spot them | Cross-checked in code; unverified ones are removed automatically |
| Links | Whatever the model invents | Only your site, sources you listed, allowed domains and .gov/.edu |
| Google spam rules | Not checked | **Google Axis** audit: near-duplicates, copied sentences, novelty, unsourced stats, promises, publishing pace |
| "Sounds like AI" | Left in | **Humanizer** fixes the safe tells in code and lists the rest |
| Topics | You think them up | From Google's search suggestions for your services and towns, **buyer searches first** |
| Page type | One long article for everything | **Raza Begg SEO**: short conversion landing pages for buyer searches, fuller guides for learning searches, one call to action |
| AI answer engines (AEO/GEO) | Not considered | Answer-first intros, FAQ structured data, IndexNow, and a share kit for Reddit, X, LinkedIn, YouTube Shorts and Medium |
| Publishing | Copy and paste | Built-in `/guides` pages, **WordPress**, or **GitHub** Markdown (Next.js, Astro, Hugo…) |
| AI agents | Rare | **MCP server**, REST API and OpenAPI: Claude, ChatGPT, Cursor, Grok and your own agents |
| Cost | Monthly subscription | Your own AI key (free models work) + **lifetime licence** |

## What a day looks like

1. **7:17 AM**: the autopilot picks the top topic people search for, built from your services and areas, with buyer searches first (*"roof inspection cost plano"*).
2. It writes a short landing page for a buyer search, or a ~1,200-word guide for a learning search, using **only your fact sheet**.
3. A second AI pass **proofreads** it and removes claims the facts don't support.
4. Code runs the **Humanizer**, the **cross-check**, the **self-correction**, the **Google Axis** audit and the **Raza Begg SEO** checklist.
5. In *publish* mode, a guide that is clean on every code check **publishes itself** to your site, WordPress or GitHub. Otherwise it waits for you with a list of exactly what to fix.
6. You get a short email or webhook with the link and the report.

<table><tr>
<td><img src="docs/images/article.png" alt="Article page with the Google Axis report listing findings and Publish button" width="420"></td>
<td><img src="docs/images/guide-mobile.png" alt="A published guide on a phone, with table of contents" width="200"></td>
</tr></table>

## Quick start

You need three free things: a **Postgres database** ([Neon](https://neon.tech) or [Supabase](https://supabase.com)), an **AI key** ([OpenRouter](https://openrouter.ai) has free models) and a **[Vercel](https://vercel.com)** account.

1. Press **Deploy with Vercel** above and fill in:

   | Variable | What to put |
   |---|---|
   | `DATABASE_URL` | Your Postgres connection string |
   | `ADMIN_PASSWORD` | A password of 8+ characters for the admin area |
   | `CRON_SECRET` | Any long random text (Vercel uses it to run the daily job) |
   | `OPENROUTER_API_KEY` | Your OpenRouter key (or see [other AI options](docs/deploy.md#2-get-an-ai-key)) |
   | `SITE_URL` | The address this app will live at, e.g. `https://guides.yoursite.com` |

2. Open `/admin`, sign in, and go to **Setup**: describe your business and add your **verified facts**.
3. Go to **Topics → Find new topics**, then **Write it** on one. Read the report, press **Publish**.
4. On the **Dashboard**, turn on the daily autopilot.

That's it. There are no database migrations to run: tables are created on first use.
Full walkthrough with screenshots: **[docs/deploy.md](docs/deploy.md)**.

## Raza Begg SEO, built in

Zen Articles follows the **Raza Begg SEO Skill Framework**: conversion-first SEO, AEO and GEO.

- **Warm searchers first.** Cost, quote, hire, best-of and service-plus-town searches are ranked first and written as short landing pages (500–850 words) that answer in two sentences.
- **One clear next step.** Your call-to-action button sits under the answer, at the end, and as a fixed button on phones. Landing pages can't publish without one.
- **A scored checklist.** Searcher's words in the title, SEO title, intro and headings; answer first; quick-answer FAQs; verified prices and areas; internal links.
- **Get cited by AI engines.** FAQ structured data, IndexNow pings and a share kit with drafts for Reddit, X, LinkedIn, YouTube Shorts and Medium for every published page.

Details: **[docs/raza-begg-seo.md](docs/raza-begg-seo.md)**.

## Use it on an existing website

Zen Articles runs beside your site and sends finished guides into it:

- **WordPress**: posts through WordPress's built-in REST API with an application password. No plugin.
- **GitHub**: commits a Markdown file with front matter to your repo; your host rebuilds the site.
- **Built-in pages**: fast `/guides` pages with Article, FAQ and Breadcrumb structured data, a sitemap and `llms.txt`.

See **[docs/publishing.md](docs/publishing.md)**.

## Let AI agents run it

Every action is a tool. Connect Claude Code in one line:

```bash
claude mcp add --transport http zen-articles https://YOUR-SITE/api/mcp --header "Authorization: Bearer za_YOUR_KEY"
```

17 tools: `get_site`, `list_facts`, `add_fact`, `find_topics`, `write_article`, `check_article`, `seo_audit`, `get_share_kit`, `publish_article` and more. The REST API (`POST /api/v1/<tool>`) and `/openapi.json` expose the same tools for GPT Actions, n8n, Make, LangChain or anything that speaks HTTP. Agents get the same guard rails as people: **`publish_article` refuses any guide that fails a code check.** See **[docs/agents.md](docs/agents.md)**.

## Built for rank and rent

One deploy per site, each with its own facts, towns and autopilot. Guides only state what's true for that business, so you can hand a site to a renter without worrying about invented prices or promises. See **[docs/rank-and-rent.md](docs/rank-and-rent.md)**.

## Licence

Zen Articles is **source-available with a paid lifetime licence**, one-time payment, for every site you run.
Everything works before you buy; an unlicensed copy shows a small notice in the admin area. Paste your key in **Setup → Licence** to remove it.

**[Get a lifetime licence →](#licence)** *(checkout link coming at launch)*

Full terms: [LICENSE.md](LICENSE.md).

## What's inside

```
src/engine/        Pure, tested logic, no I/O: prompts, cross-check, self-correction, Humanizer, Google Axis, topics, Markdown
src/lib/           Database, AI providers, articles, autopilot, publishing, licence, agent tools
src/app/admin/     Admin screens
src/app/guides/    Public guide pages with structured data
src/app/api/       Daily cron, MCP server, REST API
tests/             Unit tests and an end-to-end test against real Postgres
```

Next.js 15 · React 19 · TypeScript · PostgreSQL · no other runtime dependencies.

## Honest limits

- It checks **prices, percentages, dates, phone numbers, links, and numbered claims about experience, warranties and customers** against your facts, in the page and in its SEO title and description. It catches a verified price used for the wrong service only when both are named in your facts. It can't check every general statement, so the AI proofread and your review still matter. Read a few guides before turning on auto-publish.
- Google Axis encodes Google's published spam and helpful-content guidance as rules. It lowers risk; nobody can promise rankings.
- Topic ideas come from Google's public search suggestions, which show what people type, not search volumes.
- Guides are only as good as your facts. Add real prices, areas and sources.

## Credits

The Humanizer is adapted from [blader/humanizer](https://github.com/blader/humanizer) (MIT, © 2025 Siqi Chen), built on Wikipedia's *Signs of AI writing*.
