import { describe, expect, it } from "vitest";
import { amounts, autoCorrect, crossCheck, dates, percents, phones } from "@/engine/factcheck";
import { humanizeArticle, humanizerTells } from "@/engine/humanizer";
import { axisAudit, topicWords } from "@/engine/axis";
import { classify, isRelevant, parseSuggestions, rankIdeas, seedQueries, topicKeywords } from "@/engine/topics";
import { buildDraftPrompt, parseDraft } from "@/engine/prompt";
import { renderMarkdown } from "@/engine/markdown";
import { EMPTY_PROFILE, readinessProblems, type Fact } from "@/engine/types";

const FACTS: Fact[] = [
  { kind: "service", label: "Roof repair", value: "", url: null },
  { kind: "service", label: "Roof replacement", value: "", url: null },
  { kind: "area", label: "Plano, TX", value: "", url: null },
  { kind: "price", label: "Roof inspection", value: "$150", url: null },
  { kind: "phone", label: "Office", value: "(214) 555-0182", url: null },
  { kind: "fact", label: "Hail season", value: "Most hail claims are filed between March 15 and June 30", url: null },
  { kind: "source", label: "Texas Department of Insurance", value: "", url: "https://www.tdi.texas.gov/consumer/storms/index.html" },
];
const PROFILE = { ...EMPTY_PROFILE, name: "Example Roofing Co", url: "https://example-roofing.com", niche: "roof repair", guidesPath: "/guides" };

describe("cross-check", () => {
  it("reads prices, dates and phone numbers the way people write them", () => {
    expect(amounts("$150, $1,200 and $10k").map((x) => x.value)).toEqual(["150", "1200", "10000"]);
    expect(dates("by March 15 or Jun 30th").map((x) => x.key)).toEqual(["3-15", "6-30"]);
    expect(phones("Call (214) 555-0182 or 214.555.0182").map((x) => x.digits)).toEqual(["2145550182", "2145550182"]);
  });
  it("passes facts that are in the business's data and flags the rest", () => {
    const base = { title: "Roof inspections in Plano", faqs: [], source_urls: ["https://www.tdi.texas.gov/consumer/storms/index.html"] };
    expect(crossCheck({ ...base, intro: "An inspection is $150. Call (214) 555-0182.", body_md: "Claims peak March 15. See [TDI](https://www.tdi.texas.gov/x) and [our roof guide](https://example-roofing.com/roofs)." }, FACTS, PROFILE, new Set())).toEqual([]);
    const bad = crossCheck({ ...base, intro: "Repairs cost $9,999 by April 2. Call 972-555-0100.", body_md: "Read [this](https://www.angi.com/x) and [that](/guides/made-up)." }, FACTS, PROFILE, new Set(["real-one"]));
    expect(bad.map((i) => i.kind).sort()).toEqual(["amount", "date", "guide", "link", "phone"]);
  });
});

describe("cross-check: what used to slip through", () => {
  const facts: Fact[] = [...FACTS, { kind: "fact", label: "Experience", value: "Family-owned since 2009, 10-year workmanship warranty, 1,200 customers", url: null }, { kind: "price", label: "Gutter cleaning", value: "from $129, 15% off in spring", url: null }];
  const base = { title: "Roof inspections in Plano", seo_title: null as string | null, meta_description: null as string | null, intro: "", body_md: "", faqs: [], source_urls: [] as string[] };
  const kinds = (body_md: string) => crossCheck({ ...base, body_md }, facts, PROFILE, new Set()).map((i) => i.kind);
  it("reads the other ways people write figures", () => {
    expect(amounts("9,500 dollars, USD 150, $150-300 and $1.5k to $2k").map((x) => x.value)).toEqual(["9500", "150", "150", "300", "1500", "2000"]);
    expect(dates("12/31/2026, 15 March, 2026-06-30 and 24/7").map((x) => x.key)).toEqual(["12-31", "3-15", "6-30"]);
    expect(percents("40% off, 12.5 percent").map((x) => x.value)).toEqual(["40", "12.5"]);
    expect(phones("(214)5550182 or 2145550182").map((x) => x.digits)).toEqual(["2145550182", "2145550182"]);
  });
  it.each([["A new roof costs 9,500 dollars.", "amount"], ["Expect 40% off.", "percent"], ["Offer ends 12/31/2026.", "date"], ["We have 25 years of experience.", "claim"], ["Trusted since 1998.", "claim"], ["It has a 25-year warranty.", "claim"], ["Join 4,800 happy customers.", "claim"], ["Expect $150-300.", "amount"]])("flags %s", (text, kind) => { expect(kinds(text)).toEqual([kind]); });
  it.each(["Family-owned since 2009.", "Our 10-year workmanship warranty covers it.", "More than 1,200 customers trust us.", "Gutter cleaning is $129.", "Save 15% in spring.", "Shingles last about 20 years and we answer 24/7.", "See [the rules](https://www.tdi.texas.gov/doc/9725550100?x=3%20a).", "An inspection before roof replacement is $150.", "It costs $150.", "Roof inspections cost $150."])("accepts %s", (text) => { expect(kinds(text)).toEqual([]); });
  it("catches a verified price given to the wrong service, and removes only that sentence", () => {
    const d = { ...base, intro: "An inspection is $150.", body_md: "A full roof replacement is $150. Roof inspection stays $150." };
    const issues = crossCheck(d, facts, PROFILE, new Set());
    expect(issues).toMatchObject([{ kind: "amount", sentence: "A full roof replacement is $150." }]);
    expect(autoCorrect(d, issues).fixed).toMatchObject({ intro: "An inspection is $150.", body_md: "Roof inspection stays $150." });
  });
  it("copes with the line endings a browser form sends", () => {
    const d = { ...base, body_md: "## Prices\r\n\r\nRoof inspection is $150.\r\nRepairs are $9,999. Ask us." };
    expect(autoCorrect(d, crossCheck(d, facts, PROFILE, new Set())).fixed.body_md).toBe("## Prices\n\nRoof inspection is $150.\nAsk us.");
  });
  it("checks and corrects the SEO title and meta description", () => {
    const d = { ...base, seo_title: "Roof Inspection Cost From $79", meta_description: "Roof inspections from just $79, call (214) 555-9999 today. What an inspection includes.", intro: "A roof inspection in Plano is $150 and takes about an hour. It tells you whether a repair can wait." };
    const issues = crossCheck(d, facts, PROFILE, new Set());
    expect(issues.map((i) => i.text)).toEqual(["$79", "(214) 555-9999"]);
    const { fixed } = autoCorrect(d, issues);
    expect(fixed.seo_title).toBe("Roof Inspection Cost");
    expect(fixed.meta_description).toBe("What an inspection includes. A roof inspection in Plano is $150 and takes about an hour.");
    expect(crossCheck(fixed, facts, PROFILE, new Set())).toEqual([]);
  });
});

describe("self-correction", () => {
  it("removes what isn't verified and never adds anything", () => {
    const draft = {
      title: "Roof Repair for $9,999", seo_title: "Roof Repair in Plano: Costs, Warning Signs, Insurance Claims and When to Replace", meta_description: "A practical guide to roof repair in Plano, what it costs and when to call.",
      intro: "An inspection is $150. Some roofers quote $9,999 on April 2.",
      body_md: "## Repairs from $9,999\n\n- Call 972-555-0100 today.\n- Check the attic for leaks.\n\nRead [Angi](https://www.angi.com/x) and [our old guide](/guides/made-up). See [TDI](https://www.tdi.texas.gov/consumer/storms/index.html).",
      faqs: [{ q: "Is it $9,999?", a: "Ask for a quote." }, { q: "Can I call?", a: "Call 972-555-0100. We answer fast." }],
      source_urls: ["https://www.tdi.texas.gov/consumer/storms/index.html", "https://www.angi.com/x"],
    };
    const issues = crossCheck(draft, FACTS, PROFILE, new Set());
    const { fixed, notes } = autoCorrect(draft, issues);
    expect(crossCheck(fixed, FACTS, PROFILE, new Set())).toEqual([]);
    expect(fixed.title).toBe("Roof Repair");
    expect(fixed.intro).toBe("An inspection is $150.");
    expect(fixed.body_md).toBe("## Repairs\n\n- Check the attic for leaks.\n\nRead Angi and our old guide. See [TDI](https://www.tdi.texas.gov/consumer/storms/index.html).");
    expect(fixed.faqs).toEqual([{ q: "Can I call?", a: "We answer fast." }]);
    expect(fixed.source_urls).toEqual(["https://www.tdi.texas.gov/consumer/storms/index.html"]);
    expect(fixed.seo_title!.length).toBeLessThanOrEqual(65);
    expect(notes.length).toBeGreaterThan(5);
    const words = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9$,]+/g));
    for (const w of words(fixed.body_md + fixed.intro)) expect(words(draft.body_md + draft.intro).has(w)).toBe(true);
    expect(autoCorrect(fixed, [])).toEqual({ fixed, notes: [] });
  });
});

describe("humanizer", () => {
  it("fixes safe tells in code and lists the rest", () => {
    const a = { title: "Roof repair", intro: "Certainly! A roof serves as the first line of defense — and it matters!", body_md: "## Signs\n\nIn order to spot damage, look up.", faqs: [] };
    const { fixed, changes } = humanizeArticle(a);
    expect(fixed.intro).toBe("A roof is the first line of defense, and it matters.");
    expect(fixed.body_md).toContain("To spot damage");
    expect(changes.length).toBeGreaterThan(1);
    expect(humanizerTells({ ...a, intro: "Let's dive in. This roof is a testament to seamless craftsmanship." })).toEqual(expect.arrayContaining([expect.stringContaining("staged opener")]));
  });
});

describe("Google Axis", () => {
  const body = (topic: string) => Array.from({ length: 10 }, (_, i) => `Point ${i} about ${topic} with its own details, price $150 and a call to (214) 555-0182 for step ${i}.`).join("\n\n");
  it("blocks a near-duplicate topic and promises, passes an original guide", () => {
    const others = [{ id: "1", title: "Roof Repair Cost in Plano", slug: "roof-repair-cost-plano", intro: "x", body_md: body("costs"), status: "published" }];
    const dup = axisAudit({ title: "How Much Does Roof Repair Cost in Plano", slug: "x", intro: "y", body_md: body("other"), faqs: [] }, others);
    expect(dup.blocking).toBe(true);
    expect(dup.findings.map((f) => f.rule)).toContain("Near-duplicate topic");
    const promise = axisAudit({ title: "Gutter cleaning schedule", slug: "g", intro: "Results guaranteed.", body_md: body("gutters"), faqs: [] }, []);
    expect(promise.findings[0].level).toBe("critical");
    const attic = ["Hot upstairs rooms in July often point to trapped attic heat.", "Frost on the underside of the decking in January means moist air is not leaving.", "Curling shingles near the ridge can follow years of poor airflow.",
      "Soffit vents blocked by insulation stop cool air from entering.", "A ridge vent works with soffit intake to move air through the space.", "Ask for a $150 inspection and call (214) 555-0182 to book it.",
      "Bring photos of any stains on bedroom ceilings.", "Measure the attic floor so the crew can size the vents.", "Check the bathroom fan ducts end outside, not in the attic."].join("\n\n");
    expect(axisAudit({ title: "Signs your attic needs ventilation", slug: "a", intro: "Look for heat.", body_md: attic, faqs: [] }, others).blocking).toBe(false);
    expect([...topicWords("Roof repair prices")]).toEqual([...topicWords("roof fixing cost")]);
  });
});

describe("topics", () => {
  it("builds searches from services and areas and keeps on-topic ideas", () => {
    const seeds = seedQueries(PROFILE, FACTS);
    expect(seeds).toContain("how much does roof repair cost");
    expect(seeds).toContain("roof repair plano");
    expect(parseSuggestions(["roof", ["Roof Repair Cost", "roof jobs"]])).toEqual(["roof repair cost", "roof jobs"]);
    const kw = topicKeywords(PROFILE, FACTS);
    expect(isRelevant("roof repair cost plano", kw)).toBe(true);
    expect(isRelevant("roofing jobs near me", kw)).toBe(false);
    expect(isRelevant("best pizza dallas", kw)).toBe(false);
    expect(classify("roof repair cost plano", ["plano"])).toBe("cost");
    const ideas = rankIdeas([{ seed: "roof repair", suggestions: ["roof repair cost", "roof repair near me", "roof repair cost"] }, { seed: "roof", suggestions: ["roof repair cost"] }], kw, [{ title: "Signs of roof damage", slug: "signs-of-roof-damage" }]);
    expect(ideas.map((i) => i.query)).toEqual(["roof repair cost"]);
  });
});

describe("prompts, parsing, rendering, rules", () => {
  it("puts only the business's facts in the prompt", () => {
    const p = buildDraftPrompt("Roof Repair Cost", "cost", PROFILE, FACTS);
    expect(p.user).toContain("Roof inspection: $150");
    expect(p.system).toContain("Never invent prices");
  });
  it("parses JSON and Markdown drafts", () => {
    const j = parseDraft('```json\n{"title":"Roof Repair Cost","intro":"Hi","body_md":"## A","faqs":[{"q":"Q?","a":"A."}],"source_urls":["https://x.gov","http://bad"]}\n```');
    expect(j).toMatchObject({ slug: "roof-repair-cost", source_urls: ["https://x.gov"] });
    expect(parseDraft("# Title Here\n\nIntro line.\n\n## Part\n\nText [x](https://a.gov).")).toMatchObject({ title: "Title Here", intro: "Intro line.", source_urls: ["https://a.gov"] });
    expect(parseDraft("nothing")).toHaveProperty("error");
  });
  it("renders safe HTML only", () => {
    const { html } = renderMarkdown("## Hi\n\n<script>x</script> [bad](javascript:alert(1)) [ok](https://a.gov)");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("javascript:");
    expect(html).toContain('href="https://a.gov"');
  });
  it("lists readiness problems", () => {
    const p = readinessProblems({ slug: "Bad Slug", title: "Short", seo_title: null, meta_description: "x", intro: "x", body_md: "Act now, results guaranteed.", faqs: [], source_urls: [] });
    expect(p.join(" ")).toMatch(/slug.*Title is too short.*Meta description.*introduction.*words.*guarantee.*urgency/s);
  });
});
