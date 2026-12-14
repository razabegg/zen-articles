import { describe, expect, it } from "vitest";
import { buyerSeeds, formatFor, relatedGuides, searchIntent, seoAudit, shareKit } from "@/engine/rbseo";
import { rankIdeas } from "@/engine/topics";
import { buildDraftPrompt, buildProofreadPrompt } from "@/engine/prompt";
import { EMPTY_PROFILE, readinessProblems, type Fact } from "@/engine/types";

const FACTS: Fact[] = [
  { kind: "service", label: "Roof repair", value: "", url: null },
  { kind: "area", label: "Plano, TX", value: "", url: null },
  { kind: "price", label: "Roof inspection", value: "$150", url: null },
];
const P = { ...EMPTY_PROFILE, name: "Example Roofing Co", url: "https://example-roofing.com", niche: "roof repair", ctaText: "Get a free quote", ctaUrl: "https://example-roofing.com/contact" };

const PAGE = {
  title: "Roof Repair Cost in Plano", seo_title: "Roof Repair Cost in Plano: What You'll Pay", meta_description: "What roof repair costs in Plano, what changes the price, and how to get an accurate quote from a local roofer.",
  intro: "Roof repair in Plano usually starts with a $150 inspection, and the price depends on the damage it finds.",
  body_md: "## What affects roof repair cost\n\nText.\n\n## Areas we serve in Plano\n\nText. See [our inspection guide](/guides/roof-inspection).\n\n## How to choose a roofer\n\nText.\n\n## What to do next\n\nBook an inspection.",
  faqs: [{ q: "How much is an inspection?", a: "It costs $150." }, { q: "Do you serve Plano?", a: "Yes, Plano, TX." }], format: "landing" as const,
};

describe("Raza Begg SEO: intent and format", () => {
  it("treats buying and hiring searches as warm and learning searches as cold", () => {
    expect(searchIntent("roof repair cost plano")).toBe("warm");
    expect(searchIntent("how much does roof repair cost")).toBe("warm");
    expect(searchIntent("best roofing company")).toBe("warm");
    expect(searchIntent("roofing plano", ["Plano, TX"])).toBe("warm");
    expect(searchIntent("what is roof flashing")).toBe("cold");
    expect(searchIntent("what is roof repair")).toBe("cold");
    expect(searchIntent("roof repair plano")).toBe("warm");
    expect(searchIntent("roof shingle history")).toBe("cold");
    expect(formatFor("warm")).toBe("landing");
    expect(formatFor("cold")).toBe("guide");
  });
  it("adds buyer-intent seeds and ranks warm searches first", () => {
    expect(buyerSeeds(["roof repair"], ["plano"])).toEqual(expect.arrayContaining(["best roof repair", "roof repair quote", "roof repair company plano"]));
    const ideas = rankIdeas([{ seed: "roof repair", suggestions: ["what is roof repair", "roof repair quote"] }], ["roof", "repair"], []);
    expect(ideas[0].query).toBe("roof repair quote");
  });
  it("gives landing pages concise rules and a lower word minimum", () => {
    const d = buildDraftPrompt("Roof Repair Quote", "cost", P, FACTS, "landing");
    expect(d.system).toContain("CONVERSION LANDING PAGE");
    expect(d.system).not.toContain("about 1,200 words of body text");
    expect(buildProofreadPrompt({ ...PAGE, source_urls: [] }, P, FACTS).system).toContain("500–850 words");
    const words = Array.from({ length: 520 }, (_, i) => `w${i}`).join(" ");
    const base = { slug: "x", title: "Roof repair cost in Plano", seo_title: null, meta_description: "x".repeat(90), intro: "y".repeat(90), body_md: words, faqs: [], source_urls: [] };
    expect(readinessProblems({ ...base, format: "landing" }).join(" ")).not.toMatch(/words/);
    expect(readinessProblems({ ...base, format: "guide" }).join(" ")).toMatch(/At least 900/);
  });
});

describe("Raza Begg SEO: audit", () => {
  it("passes a focused landing page", () => {
    const r = seoAudit(PAGE, { topic: "roof repair cost plano", format: "landing", profile: P, facts: FACTS, otherGuides: 3 });
    expect(r.intent).toBe("warm");
    expect(r.findings).toEqual([]);
    expect(r.score).toBe(100);
  });
  it("blocks a landing page without a call to action and flags missed search words", () => {
    const r = seoAudit({ ...PAGE, title: "Everything About Shingles", intro: "In today's world, homes matter.", faqs: [] }, { topic: "roof repair cost plano", format: "landing", profile: { ctaText: "", ctaUrl: "" }, facts: FACTS, otherGuides: 0 });
    expect(r.findings.find((f) => f.rule === "No call to action")?.level).toBe("high");
    expect(r.findings.map((f) => f.rule)).toEqual(expect.arrayContaining(["Title doesn't match the search", "Intro doesn't address the search", "Intro takes too long to answer", "Too few quick answers"]));
    expect(r.score).toBeLessThan(50);
  });
  it("only advises (never blocks) on guides without a call to action", () => {
    const r = seoAudit(PAGE, { topic: "what is roof flashing", format: "guide", profile: { ctaText: "", ctaUrl: "" }, facts: FACTS, otherGuides: 0 });
    expect(r.findings.some((f) => f.level === "high")).toBe(false);
    expect(r.findings.map((f) => f.rule)).toContain("Cold search");
  });
});

describe("Raza Begg SEO: related guides and share kit", () => {
  it("links related guides by shared topic words", () => {
    const others = [{ slug: "a", title: "Roof inspection cost in Plano" }, { slug: "b", title: "Gutter cleaning tips" }, { slug: "c", title: "Roof repair warning signs" }];
    expect(relatedGuides({ slug: "z", title: "Roof repair cost Plano" }, others).map((o) => o.slug)).toEqual(["a", "c"]);
  });
  it("builds honest off-site drafts from the page", () => {
    const k = shareKit(PAGE, P, "https://example-roofing.com/guides/roof-repair-cost-plano");
    expect(k.reddit.body).toMatch(/Disclosure: I'm with Example Roofing Co\./);
    expect(k.x.every((t) => t.length <= 270)).toBe(true);
    expect(k.x[0]).toContain("$150 inspection");
    expect(k.x.at(-1)).toContain("https://example-roofing.com/guides/roof-repair-cost-plano");
    expect(k.linkedin).toContain("What affects roof repair cost");
    expect(k.youtubeShort.script).toMatch(/^HOOK/);
    expect(k.medium.body).toMatch(/canonical/);
  });
});
