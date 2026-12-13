import "server-only";
import { AiTimeoutError, readChatStream } from "@/engine/stream";

/**
 * One AI request, on the site owner's own key. Providers:
 *   openrouter  OPENROUTER_API_KEY   (hundreds of models, several free)
 *   xai         XAI_API_KEY          (Grok)
 *   openai      OPENAI_API_KEY, optional OPENAI_BASE_URL for any OpenAI-compatible service (Groq, Together, DeepSeek…)
 *   ollama      OLLAMA_BASE_URL      (a model on your own machine)
 * AI_PROVIDER picks one (otherwise the first with a key), AI_MODEL picks the model.
 */
export type Provider = "openrouter" | "xai" | "openai" | "ollama";

export function aiConfig(): { provider: Provider | null; model: string } {
  const env = process.env;
  const want = (env.AI_PROVIDER ?? "").trim().toLowerCase() as Provider;
  const has: Record<Provider, boolean> = { openrouter: !!env.OPENROUTER_API_KEY, xai: !!env.XAI_API_KEY, openai: !!env.OPENAI_API_KEY, ollama: !!env.OLLAMA_BASE_URL };
  const provider = (want && has[want] ? want : (Object.keys(has) as Provider[]).find((p) => has[p])) ?? null;
  const defaults: Record<Provider, string> = { openrouter: "openrouter/auto", xai: "grok-3-mini", openai: "gpt-4o-mini", ollama: "llama3.1" };
  return { provider, model: (env.AI_MODEL ?? "").trim() || (provider ? defaults[provider] : "") };
}

/** How long the AI may take to start answering before we call it busy. */
export const START_TIMEOUT_MS = 150_000;

export async function runAi(systemPrompt: string, userPrompt: string, opts: { maxOutputTokens?: number; timeoutMs?: number } = {}): Promise<string> {
  const c = aiConfig();
  if (!c.provider) throw new Error("No AI is connected. Add OPENROUTER_API_KEY (or XAI_API_KEY, OPENAI_API_KEY or OLLAMA_BASE_URL) in your host's environment settings.");
  const timeoutMs = Math.max(10_000, opts.timeoutMs ?? 120_000);
  const deadline = Date.now() + timeoutMs;
  const messages = [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt }];
  try {
    let text: string;
    if (c.provider === "ollama") {
      const res = await fetch(`${process.env.OLLAMA_BASE_URL!.replace(/\/$/, "")}/api/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: c.model, stream: false, messages }), signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) throw new Error(`ollama ${res.status}: ${(await res.text()).slice(0, 200)}`);
      text = String((await res.json()).message?.content ?? "");
    } else {
      const url = c.provider === "xai" ? "https://api.x.ai/v1/chat/completions"
        : c.provider === "openrouter" ? "https://openrouter.ai/api/v1/chat/completions"
        : `${(process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "")}/chat/completions`;
      const key = c.provider === "xai" ? process.env.XAI_API_KEY : c.provider === "openrouter" ? process.env.OPENROUTER_API_KEY : process.env.OPENAI_API_KEY;
      const body: Record<string, unknown> = { model: c.model, max_tokens: opts.maxOutputTokens ?? 3000, stream: true, messages };
      // Thinking models otherwise go silent for minutes before writing.
      if (c.provider === "openrouter") body.reasoning = { effort: "low", exclude: true };
      const startMs = Math.min(START_TIMEOUT_MS, timeoutMs);
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), startMs);
      const res = await fetch(url, {
        method: "POST", signal: abort.signal, body: JSON.stringify(body),
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(c.provider === "openrouter" ? { "HTTP-Referer": process.env.SITE_URL || "https://github.com/razabegg/zen-articles", "X-Title": "Zen Articles" } : {}) },
      }).catch((e) => { throw abort.signal.aborted ? new AiTimeoutError(`The AI service didn't start answering within ${Math.round(startMs / 1000)} seconds (it was probably busy).`) : e; })
        .finally(() => clearTimeout(timer));
      if (!res.ok) throw new Error(`${c.provider} ${res.status}: ${(await res.text()).slice(0, 200)}`);
      text = (await readChatStream(res, { idleMs: 120_000, deadline, abort })).text;
    }
    text = text.replace(/^\s*<think>[\s\S]*?<\/think>\s*/i, "").trim();
    if (!text) throw new Error("The model returned an empty answer.");
    return text;
  } catch (e) {
    const err = e as Error;
    err.message = `${err.message} (model: ${c.model}, after ${Math.round((Date.now() - (deadline - timeoutMs)) / 1000)} seconds)`;
    throw err;
  }
}
