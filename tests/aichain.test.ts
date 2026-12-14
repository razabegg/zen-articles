import { describe, expect, it } from "vitest";
import { AllModelsFailed, MAX_CHAIN, cleanChain, runWithFallback, type ChainEntry } from "@/engine/aichain";

const a: ChainEntry = { provider: "openrouter", model: "model-a" };
const b: ChainEntry = { provider: "ollama", model: "model-b" };
const c: ChainEntry = { provider: "xai", model: "model-c" };

describe("cleanChain", () => {
  it("drops blanks, lowercases providers, removes duplicates and keeps order", () => {
    const out = cleanChain([
      { provider: " OpenRouter ", model: " model-a " },
      { provider: "", model: "x" },
      { provider: "ollama", model: "" },
      { provider: "openrouter", model: "model-a" },
      b,
    ]);
    expect(out).toEqual([a, b]);
  });

  it("keeps at most MAX_CHAIN models", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ provider: "openrouter", model: `m${i}` }));
    expect(cleanChain(many)).toHaveLength(MAX_CHAIN);
  });
});

describe("runWithFallback", () => {
  it("uses the first model that answers", async () => {
    const tried: string[] = [];
    const r = await runWithFallback([a, b], async (e) => { tried.push(e.model); return `ok from ${e.model}`; }, { deadline: Date.now() + 60_000, maxAttemptMs: 30_000 });
    expect(r.value).toBe("ok from model-a");
    expect(r.used).toEqual(a);
    expect(tried).toEqual(["model-a"]);
    expect(r.failures).toEqual([]);
  });

  it("falls back to the next model when one is slow or fails", async () => {
    const r = await runWithFallback([a, b, c], async (e) => {
      if (e.model === "model-a") throw new Error("busy (after 150 seconds)");
      return `ok from ${e.model}`;
    }, { deadline: Date.now() + 60_000, maxAttemptMs: 30_000 });
    expect(r.used).toEqual(b);
    expect(r.failures).toEqual(["openrouter model-a: busy (after 150 seconds)"]);
  });

  it("reports every failure when no model answers", async () => {
    await expect(runWithFallback([a, b], async () => { throw new Error("down"); }, { deadline: Date.now() + 60_000, maxAttemptMs: 30_000 }))
      .rejects.toBeInstanceOf(AllModelsFailed);
    try {
      await runWithFallback([a, b], async () => { throw new Error("down"); }, { deadline: Date.now() + 60_000, maxAttemptMs: 30_000 });
    } catch (err) {
      expect((err as AllModelsFailed).failures).toHaveLength(2);
      expect((err as Error).message).toContain("model-b");
    }
  });

  it("caps each attempt at maxAttemptMs and at the time left in the budget", async () => {
    const seen: number[] = [];
    let clock = 0;
    const now = () => clock;
    await runWithFallback([a, b], async (_e, timeoutMs) => { seen.push(timeoutMs); throw new Error("slow"); }, { deadline: 100_000, maxAttemptMs: 40_000, now, minAttemptMs: 1_000 })
      .catch(() => undefined);
    expect(seen[0]).toBe(40_000);
    clock = 90_000;
    seen.length = 0;
    await runWithFallback([a, b], async (_e, timeoutMs) => { seen.push(timeoutMs); throw new Error("slow"); }, { deadline: 100_000, maxAttemptMs: 40_000, now, minAttemptMs: 1_000 })
      .catch(() => undefined);
    expect(seen[0]).toBe(10_000);
  });

  it("stops trying when too little time is left for another model", async () => {
    let clock = 0;
    const tried: string[] = [];
    await runWithFallback([a, b, c], async (e) => { tried.push(e.model); clock = 99_000; throw new Error("slow"); }, { deadline: 100_000, maxAttemptMs: 90_000, now: () => clock, minAttemptMs: 15_000 })
      .catch(() => undefined);
    expect(tried).toEqual(["model-a"]);
  });
});
