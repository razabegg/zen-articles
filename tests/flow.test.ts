/** End to end against real PostgreSQL, with a stand-in AI: setup → topics → autopilot → publish → agents (MCP + REST). */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Pool } from "pg";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgres://scholar:scholar@localhost:5432/zen_test";
process.env.OPENROUTER_API_KEY = "test";
vi.mock("server-only", () => ({}));

let extra = "";            // appended to the AI's draft
let proofread: "ok" | "busy" | "garbage" = "ok";
const calls: string[] = [];
const notices: { subject: string; text: string }[] = [];

const WORDS = ["shingle", "flashing", "decking", "gutter", "valley", "ridge", "underlayment", "soffit", "fascia", "chimney", "skylight", "vent", "drip edge", "membrane", "nail line", "attic", "insulation", "ice shield", "boot", "sealant"];
function draftJson(topic: string) {
  const paras = WORDS.map((w, i) => `The ${w} is part ${i + 1} of a sound roof, and checking the ${w} after a storm tells you whether a repair can wait. Look for ${w} wear from the ground with binoculars, write down what you see near the ${w}, and photograph it for your records before anyone climbs up.`);
  return JSON.stringify({
    title: `Roof Repair Guide: ${topic}`, seo_title: `Roof Repair Guide: ${topic}`.slice(0, 60),
    meta_description: "What roof repair involves in Plano, what an inspection costs, and the steps to take after storm damage, from Example Roofing Co.",
    intro: "Most roof problems start small. An inspection is $150 and tells you whether a repair can wait, so here is what to check first and when to call.",
    body_md: `## What to check first\n\n${paras.slice(0, 10).join("\n\n")}\n\n## Storm damage\n\nThe [Texas Department of Insurance](https://www.tdi.texas.gov/consumer/storms/index.html) explains claims.${extra}\n\n## What to do next\n\n${paras.slice(10).join("\n\n")}\n\nCall (214) 555-0182 to book the $150 inspection.`,
    faqs: [{ q: "How much is an inspection?", a: "An inspection is $150 and takes about an hour on most homes." }],
    source_urls: ["https://www.tdi.texas.gov/consumer/storms/index.html"],
  });
}

vi.mock("@/lib/ai", () => ({
  aiConfig: () => ({ provider: "openrouter", model: "test-model" }),
  aiChain: async () => [{ provider: "openrouter", model: "test-model" }],
  hasKey: () => true,
  testModel: async () => ({ ok: true, detail: "stub" }),
  runAi: async (system: string, user: string) => {
    if (system.includes("final copy editor")) {
      calls.push("proofread");
      if (proofread === "busy") throw new Error("openrouter 503: busy");
      if (proofread === "garbage") return "Sorry, I can't help.";
      const d = JSON.parse(user.slice(user.indexOf("{", user.indexOf("DRAFT TO CHECK")), user.lastIndexOf("}", user.indexOf("OUTPUT FORMAT")) + 1));
      return JSON.stringify({ ...d, changes: ["Tightened the intro"], removed_claims: [] });
    }
    calls.push("draft");
    return draftJson(/TOPIC: (.*)/.exec(user)?.[1] ?? "Roofs");
  },
}));

const google = (async (url: string) => {
  const q = decodeURIComponent(/q=([^&]+)/.exec(url)![1]);
  return new Response(JSON.stringify([q, q.includes("cost") ? ["roof repair cost plano", "roof repair cost calculator"] : ["roof repair warning signs", "roofing jobs near me"]]));
}) as unknown as typeof fetch;

let pool: Pool;
const notify = async (subject: string, text: string) => { notices.push({ subject, text }); };

beforeAll(async () => {
  pool = new Pool({ connectionString: process.env.DATABASE_URL });
  await pool.query("DROP TABLE IF EXISTS za_settings, za_facts, za_topics, za_articles, za_events, za_runs CASCADE");
  const { setSetting } = await import("@/lib/settings");
  const { q } = await import("@/lib/db");
  await setSetting("profile", { name: "Example Roofing Co", url: "https://example-roofing.com", niche: "roof repair", audience: "homeowners in Plano", location: "Plano, TX", guidesPath: "/guides", ctaText: "Get a free quote", ctaUrl: "https://example-roofing.com/contact" });
  for (const [kind, label, value, url] of [["service", "Roof repair", "", null], ["area", "Plano, TX", "", null], ["price", "Roof inspection", "$150", null], ["phone", "Office", "(214) 555-0182", null],
    ["source", "Texas Department of Insurance", "", "https://www.tdi.texas.gov/consumer/storms/index.html"]] as const)
    await q("INSERT INTO za_facts(kind, label, value, url) VALUES ($1,$2,$3,$4)", [kind, label, value, url]);
});
afterAll(async () => { const { closeDb } = await import("@/lib/db"); await closeDb(); await pool.end(); });
beforeEach(() => { extra = ""; proofread = "ok"; calls.length = 0; notices.length = 0; });

const nextDay = () => pool.query("UPDATE za_articles SET created_at = created_at - interval '1 day'; DELETE FROM za_runs");

describe("Zen Articles", () => {
  it("finds on-topic search ideas from the site's services and areas", async () => {
    const { refreshTopics, topicIdeas } = await import("@/lib/articles");
    const r = await refreshTopics(google);
    expect(r.found).toBeGreaterThan(1);
    const ideas = (await topicIdeas(50)).map((t) => t.query);
    expect(ideas).toContain("roof repair cost plano");
    expect(ideas).not.toContain("roofing jobs near me");
  });

  it("autopilot in draft mode writes, checks and waits for a person", async () => {
    const { runDailyArticle, getArticle } = await import("@/lib/articles");
    const { setSetting } = await import("@/lib/settings");
    expect(await runDailyArticle(google, notify)).toEqual({ status: "off" });
    await setSetting("autopilot_mode", "draft");
    const r = await runDailyArticle(google, notify);
    expect(r).toMatchObject({ status: "drafted", published: false });
    expect(calls).toEqual(["draft", "proofread"]);
    const a = (await getArticle(String(r.articleId)))!;
    expect(a.status).toBe("draft");
    expect(a.review).toMatchObject({ passed: true, issues: [], problems: [] });
    expect(notices[0].subject).toMatch(/^Ready for your approval: /);
    expect(await runDailyArticle(google, notify)).toMatchObject({ status: "already ran today" });
  });

  it("publish mode: self-corrects unverified figures, then publishes when every code check is clean", async () => {
    const { runDailyArticle, getArticle } = await import("@/lib/articles");
    const { setSetting } = await import("@/lib/settings");
    await setSetting("autopilot_mode", "publish");
    await pool.query("UPDATE za_articles SET status = 'archived'");
    await nextDay();
    extra = " Some roofers charge $9,999 by April 2.";
    const r = await runDailyArticle(google, notify);
    expect(r).toMatchObject({ status: "published", published: true });
    const a = (await getArticle(String(r.articleId)))!;
    expect(a.status).toBe("published");
    expect(a.body_md).not.toContain("$9,999");
    expect(a.body_md).toContain("[Texas Department of Insurance](https://www.tdi.texas.gov/consumer/storms/index.html) explains claims.");
    expect(a.review!.corrections!.join(" ")).toContain("$9,999");
    expect(a.published_to).toEqual([{ target: "site", ok: true, url: `https://example-roofing.com/guides/${a.slug}` }]);
    expect(notices[0].subject).toMatch(/^Published: /);
    expect(notices[0].text).toMatch(/Fixed automatically \(1\)/);
  });

  it("a busy proofreader is retried; an unusable answer publishes on the code checks alone, and says so", async () => {
    const { runDailyArticle } = await import("@/lib/articles");
    await pool.query("UPDATE za_articles SET status = 'archived'");
    await pool.query("UPDATE za_topics SET status = 'new'");
    await nextDay();
    proofread = "busy";
    const r1 = await runDailyArticle(google, notify);
    expect(r1).toMatchObject({ status: "drafted", published: false });
    expect(notices[0].text).toMatch(/Not published automatically/);
    await pool.query("UPDATE za_articles SET status = 'archived'");
    await nextDay();
    proofread = "garbage";
    extra = " A different note so this guide is not a copy of the last one.";
    const r2 = await runDailyArticle(google, notify);
    expect(r2).toMatchObject({ status: "published" });
    expect(notices.at(-1)!.text).toMatch(/AI proofread didn't answer today/);
  });

  it("publishing by hand needs the confirmation tick and refuses Google Axis blockers", async () => {
    const { publishArticle, saveArticle, getArticle } = await import("@/lib/articles");
    const pub = (await pool.query("SELECT id::text FROM za_articles WHERE status = 'published' LIMIT 1")).rows[0].id;
    const src = (await getArticle(pub))!;
    const dup = await saveArticle(null, { ...src, slug: `${src.slug}-copy`, confirmed: false });
    const r = await publishArticle(dup.id!, { requireConfirmed: true });
    expect(r.problems!.join(" ")).toMatch(/Google Axis \(high\).*I've read this guide/s);
  });

  it("SITE_URL, not the main website, is used for the app's own links", async () => {
    const { appAddress, getProfile } = await import("@/lib/settings");
    process.env.SITE_URL = "https://guides.example-roofing.com/";
    try {
      expect(await getProfile()).toMatchObject({ url: "https://example-roofing.com", appUrl: "https://guides.example-roofing.com" });
      const sitemap = (await import("@/app/sitemap")).default;
      expect((await sitemap())[0].url).toBe("https://guides.example-roofing.com/guides");
    } finally { delete process.env.SITE_URL; }
    expect((await getProfile()).appUrl).toBe("https://example-roofing.com");
    expect(appAddress("", { SITE_URL: "guides.x.com" })).toBe("https://guides.x.com");
    expect(appAddress("https://x.com", { VERCEL_PROJECT_PRODUCTION_URL: "guides.x.com" })).toBe("https://guides.x.com");
  });

  it("a guide published before SITE_URL was right shows the right link, with nothing to redo", async () => {
    const { liveLinks } = await import("@/lib/publish");
    const wp = { target: "wordpress" as const, ok: true, url: "https://wp.example.com/a" };
    expect(liveLinks({ slug: "a", published_to: [{ target: "site", ok: true, url: "https://x.com/guides/a" }, wp] }, "https://guides.x.com")).toEqual([{ target: "site", ok: true, url: "https://guides.x.com/guides/a" }, wp]);
  });

  it("taking a guide down also removes it from WordPress and GitHub, and says what is still live", async () => {
    const { setStatus, getArticle, saveArticle } = await import("@/lib/articles");
    const { setSetting } = await import("@/lib/settings");
    await setSetting("targets", { site: true, wordpress: { on: true, url: "https://wp.example.com", user: "raza", status: "publish" }, github: { on: true, repo: "me/site", branch: "main", dir: "content" } });
    process.env.WORDPRESS_APP_PASSWORD = "p w"; process.env.GITHUB_TOKEN = "t";
    const id = (await saveArticle(null, { title: "A guide to take down", intro: "x", body_md: "y" })).id!;
    const file = "https://github.com/me/site/blob/main/content/a-guide-to-take-down.md";
    const live = JSON.stringify([{ target: "site", ok: true, url: "https://x/guides/a" }, { target: "wordpress", ok: true, id: "7", url: "https://wp.example.com/a" }, { target: "github", ok: true, url: file }]);
    const publish = () => pool.query("UPDATE za_articles SET status='published', published_to=$2 WHERE id=$1", [id, live]);
    const sent: string[] = []; let wpUp = false;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      sent.push(`${init?.method ?? "GET"} ${url} ${init?.body ?? ""}`);
      return url.includes("wp-json") ? new Response("{}", { status: wpUp ? 200 : 503 }) : new Response(JSON.stringify({ sha: "abc" }));
    });
    try {
      await publish();
      expect((await setStatus(id, "archived")).stillLive!.join()).toMatch(/^WordPress \(https:\/\/wp\.example\.com\/a\): WordPress 503/);
      let a = (await getArticle(id))!;
      expect(a.status).toBe("archived");
      expect(a.last_error).toMatch(/Still live on WordPress/);
      expect(a.published_to.map((p) => !!p.removed)).toEqual([true, false, true]);
      expect(sent.find((s) => s.startsWith("DELETE"))).toContain('"sha":"abc"');
      wpUp = true; sent.length = 0;
      expect(await setStatus(id, "draft")).toEqual({});                                    // only what is left is retried
      expect(sent).toEqual(['POST https://wp.example.com/wp-json/wp/v2/posts/7 {"status":"draft"}']);
      a = (await getArticle(id))!;
      expect(a.last_error).toBeNull();
      expect((await setStatus(id, "published" as "draft")).error).toMatch(/draft or archived/);   // no way around the publishing checks
      expect((await getArticle(id))!.status).toBe("draft");
    } finally { vi.unstubAllGlobals(); delete process.env.WORDPRESS_APP_PASSWORD; delete process.env.GITHUB_TOKEN; await setSetting("targets", { site: true }); }
  });

  it("agents: MCP and REST need an API key and use the same tools", async () => {
    const { createApiKey } = await import("@/lib/auth");
    const mcp = await import("@/app/api/mcp/route");
    const rest = await import("@/app/api/v1/[tool]/route");
    const call = (body: unknown, key?: string) => mcp.POST(new Request("https://x/api/mcp", { method: "POST", headers: { "Content-Type": "application/json", ...(key ? { Authorization: `Bearer ${key}` } : {}) }, body: JSON.stringify(body) }));
    expect((await call({ jsonrpc: "2.0", id: 1, method: "tools/list" })).status).toBe(401);
    const key = await createApiKey("test agent");
    const init = await (await call({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }, key)).json();
    expect(init.result.serverInfo.name).toBe("zen-articles");
    expect((await call({ jsonrpc: "2.0", method: "notifications/initialized" }, key)).status).toBe(202);
    const list = await (await call({ jsonrpc: "2.0", id: 2, method: "tools/list" }, key)).json();
    expect(list.result.tools.map((t: { name: string }) => t.name)).toEqual(expect.arrayContaining(["get_site", "write_article", "check_article", "publish_article"]));
    const site = await (await call({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "get_site", arguments: {} } }, key)).json();
    expect(site.result.structuredContent.profile.name).toBe("Example Roofing Co");
    const bad = await (await call({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "add_fact", arguments: { kind: "price" } } }, key)).json();
    expect(bad.result.isError).toBe(true);
    const r = await rest.POST(new Request("https://x/api/v1/list_articles", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: JSON.stringify({ status: "published" }) }), { params: Promise.resolve({ tool: "list_articles" }) });
    expect((await r.json()).articles.length).toBeGreaterThan(0);
    const no = await rest.POST(new Request("https://x/api/v1/list_articles", { method: "POST", body: "{}" }), { params: Promise.resolve({ tool: "list_articles" }) });
    expect(no.status).toBe(401);
  });
});
