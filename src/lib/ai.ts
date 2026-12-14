import "server-only";
import { AiTimeoutError, readChatStream } from "@/engine/stream";
import { cleanChain, runWithFallback, type ChainEntry } from "@/engine/aichain";
import { getSetting } from "./settings";

/**
 * AI on the site owner's own keys. Providers:
 *   openrouter  OPENROUTER_API_KEY   (hundreds of models, several free)
 *   xai         XAI_API_KEY          (Grok)
 *   openai      OPENAI_API_KEY, optional OPENAI_BASE_URL for any OpenAI-compatible service
 *   ollama      OLLAMA_BASE_URL      (a model on your own machine)
 *
 * The owner chooses an ordered list of models on the Setup page (saved as "ai_chain").
 * If none is saved, the environment settings (AI_PROVIDER, AI_MODEL) are used as a single model.
 */
export type Provider = "openrouter" | "xai" | "openai" | "ollama";

export const hasKey = (p: string): boolean => {
  const env = process.env;
  return p === "openrouter" ? !!env.OPENROUTER_API_KEY : p === "xai" ? !!env.XAI_API_KEY : p === "openai" ? !!env.OPENAI_API_KEY : p === "ollama" ? !!env.OLLAMA_BASE_URL : false;
};

export function aiConfig(): { provider: Provider | null; model: string } {
  const env = process.env;
  const want = (env.AI_PROVIDER ?? "").trim().toLowerCase() as Provider;
  const providers: Provider[] = ["openrouter", "xai", "openai", "ollama"];
  const provider = (want && hasKey(want) ? want : providers.find((p) => hasKey(p))) ?? null;
  const defaults: Record<Provider, string> = { openrouter: "openrouter/auto", xai: "grok-3-mini", openai: "gpt-4o-mini", ollama: "llama3.1" };
  return { provider, model: (env.AI_MODEL ?? "").trim() || (provider ? defaults[provider] : "") };
}

/** The models to try, in order, keeping only those whose provider has a key set. */
export async function aiChain(): Promise<ChainEntry[]> {
  const saved = cleanChain(await getSetting<ChainEntry[]>("ai_chain", []));
  const usable = saved.filter((e) => hasKey(e.provider));
  if (usable.length) return usable;
  const env = aiConfig();
  return env.provider ? [{ provider: env.provider, model: env.model }] : [];
}

/** How long the AI may take to start answering before we call it busy. */
export const START_TIMEOUT_MS = 150_000;

async function callModel(e: ChainEntry, messages: { role: string; content: string }[], opts: { maxOutputTokens?: number }, timeoutMs: number): Promise<string> {
  const startedAt = Date.now();
  const deadline = startedAt + timeoutMs;
  let text: string;
  try {
    if (e.provider === "ollama") {
      const res = await fetch(`${process.env.OLLAMA_BASE_URL!.replace(/\/$/, "")}/api/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: e.model, stream: false, messages }), signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) throw new Error(`ollama ${res.status}: ${(await res.text()).slice(0, 200)}`);
      text = String((await res.json()).message?.content ?? "");
    } else {
      const url = e.provider === "xai" ? "https://api.x.ai/v1/chat/completions"
        : e.provider === "openrouter" ? "https://openrouter.ai/api/v1/chat/completions"
        : `${(process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "")}/chat/completions`;
      const key = e.provider === "xai" ? process.env.XAI_API_KEY : e.provider === "openrouter" ? process.env.OPENROUTER_API_KEY : process.env.OPENAI_API_KEY;
      const body: Record<string, unknown> = { model: e.model, max_tokens: opts.maxOutputTokens ?? 3000, stream: true, messages };
      // Thinking models otherwise go silent for minutes before writing.
      if (e.provider === "openrouter") body.reasoning = { effort: "low", exclude: true };
      const startMs = Math.min(START_TIMEOUT_MS, timeoutMs);
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), startMs);
      const res = await fetch(url, {
        method: "POST", signal: abort.signal, body: JSON.stringify(body),
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(e.provider === "openrouter" ? { "HTTP-Referer": process.env.SITE_URL || "https://github.com/razabegg/zen-articles", "X-Title": "Zen Articles" } : {}) },
      }).catch((err) => { throw abort.signal.aborted ? new AiTimeoutError(`The AI service didn't start answering within ${Math.round(startMs / 1000)} seconds (it was probably busy).`) : err; })
        .finally(() => clearTimeout(timer));
      if (!res.ok) throw new Error(`${e.provider} ${res.status}: ${(await res.text()).slice(0, 200)}`);
      text = (await readChatStream(res, { idleMs: 120_000, deadline, abort })).text;
    }
  } catch (err) {
    const error = err as Error;
    error.message = `${error.message} (after ${Math.round((Date.now() - startedAt) / 1000)} seconds)`;
    throw error;
  }
  text = text.replace(/^\s*<think>[\s\S]*?<\/think>\s*/i, "").trim();
  if (!text) throw new Error("The model returned an empty answer.");
  return text;
}

/**
 * One request. Tries each model in the owner's chain in order; if one is slow, busy or fails,
 * the next is used, all within one time budget (timeoutMs).
 */
export async function runAi(systemPrompt: string, userPrompt: string, opts: { maxOutputTokens?: number; timeoutMs?: number } = {}): Promise<string> {
  const chain = await aiChain();
  if (!chain.length) throw new Error("No AI is connected. Add OPENROUTER_API_KEY (or XAI_API_KEY, OPENAI_API_KEY or OLLAMA_BASE_URL) in your host's environment settings, then choose a model in Setup.");
  const timeoutMs = Math.max(10_000, opts.timeoutMs ?? 120_000);
  const messages = [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt }];
  const { value } = await runWithFallback(chain, (e, t) => callModel(e, messages, opts, t), { deadline: Date.now() + timeoutMs, maxAttemptMs: timeoutMs });
  return value;
}

/** Quick check that one model answers. Used by the Test button on the Setup page. */
export async function testModel(e: ChainEntry): Promise<{ ok: boolean; detail: string }> {
  if (!hasKey(e.provider)) return { ok: false, detail: `no ${e.provider} key is set` };
  try {
    const answer = await callModel(e, [{ role: "user", content: "Reply with the single word OK." }], { maxOutputTokens: 20 }, 45_000);
    return { ok: true, detail: `answered "${answer.slice(0, 40)}"` };
  } catch (err) {
    return { ok: false, detail: (err as Error).message.slice(0, 200) };
  }
}
