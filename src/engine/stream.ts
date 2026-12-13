/**
 * Read an OpenAI-style streaming chat answer (OpenRouter, xAI) as it is written.
 * A slow model is fine as long as it keeps writing: we only give up when it goes quiet
 * for `idleMs`, or when the overall `deadline` (epoch ms) passes.
 */
export class AiTimeoutError extends Error {}

export interface StreamResult { text: string; promptTokens?: number; completionTokens?: number }

export async function readChatStream(res: Response, opts: { idleMs: number; deadline: number; abort?: AbortController }): Promise<StreamResult> {
  if (!res.body) throw new Error("The model sent no data.");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "", text = "", promptTokens: number | undefined, completionTokens: number | undefined, done = false;

  const nextChunk = () => {
    const wait = Math.min(opts.idleMs, opts.deadline - Date.now());
    if (wait <= 0) return Promise.reject(new AiTimeoutError(`The AI was still writing when time ran out (${text.length} characters so far).`));
    let timer: ReturnType<typeof setTimeout>;
    return Promise.race([
      reader.read().finally(() => clearTimeout(timer)),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Date.now() >= opts.deadline
          ? new AiTimeoutError(`The AI was still writing when time ran out (${text.length} characters so far).`)
          : new AiTimeoutError(`The AI stopped responding for ${Math.round(opts.idleMs / 1000)} seconds.`)), wait);
      }),
    ]);
  };

  try {
    while (!done) {
      const { value, done: end } = await nextChunk();
      if (end) break;
      buf += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) !== -1) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line.startsWith("data:")) continue;          // comments like ": OPENROUTER PROCESSING" keep the line alive
        const data = line.slice(5).trim();
        if (data === "[DONE]") { done = true; break; }
        let j: { choices?: { delta?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number }; error?: { message?: string } };
        try { j = JSON.parse(data); } catch { continue; }
        if (j.error) throw new Error(`The AI provider reported an error: ${String(j.error.message ?? "unknown").slice(0, 200)}`);
        text += j.choices?.[0]?.delta?.content ?? "";
        if (j.usage) { promptTokens = j.usage.prompt_tokens ?? promptTokens; completionTokens = j.usage.completion_tokens ?? completionTokens; }
      }
    }
  } catch (e) {
    opts.abort?.abort();
    reader.cancel().catch(() => {});
    throw e;
  }
  return { text, promptTokens, completionTokens };
}

/** Errors worth trying again later (slow or overloaded provider), as opposed to settings problems. */
export function isTransientAiError(message: string): boolean {
  return /time ran out|stopped responding|didn'?t (?:start|respond)|in time\b|timeout|timed out|aborted|\bbusy\b|\b(408|429|500|502|503|504|520|522|524|529)\b|overloaded|rate.?limit|empty answer|ECONNRESET|fetch failed|socket|terminated|network/i.test(message);
}
