/**
 * Ordered list of AI models. The first that answers is used; if it is slow, busy or errors,
 * the next one is tried, within one overall time budget. Pure logic, no network, so it is testable.
 */
export interface ChainEntry { provider: string; model: string }

export const MAX_CHAIN = 4;
const MIN_ATTEMPT_MS = 15_000;

/** Trim, drop blanks and duplicates, keep at most MAX_CHAIN entries, in order. */
export function cleanChain(entries: ChainEntry[]): ChainEntry[] {
  const seen = new Set<string>();
  const out: ChainEntry[] = [];
  for (const e of entries) {
    const provider = String(e?.provider ?? "").trim().toLowerCase();
    const model = String(e?.model ?? "").trim();
    if (!provider || !model) continue;
    const key = `${provider}|${model}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ provider, model });
    if (out.length === MAX_CHAIN) break;
  }
  return out;
}

export class AllModelsFailed extends Error {
  constructor(public failures: string[]) {
    super(failures.length ? `No AI model answered. ${failures.join(" | ")}` : "No AI model is connected.");
  }
}

/**
 * Try each entry in order until one returns. Each attempt gets the time left in the budget,
 * capped at maxAttemptMs. Stops early when too little time is left for another attempt.
 */
export async function runWithFallback<T>(
  entries: ChainEntry[],
  attempt: (entry: ChainEntry, timeoutMs: number) => Promise<T>,
  opts: { deadline: number; maxAttemptMs: number; now?: () => number; minAttemptMs?: number },
): Promise<{ value: T; used: ChainEntry; failures: string[] }> {
  const now = opts.now ?? Date.now;
  const minMs = opts.minAttemptMs ?? MIN_ATTEMPT_MS;
  const failures: string[] = [];
  for (const entry of entries) {
    const remaining = opts.deadline - now();
    if (remaining < minMs) break;
    try {
      const value = await attempt(entry, Math.min(opts.maxAttemptMs, remaining));
      return { value, used: entry, failures };
    } catch (err) {
      failures.push(`${entry.provider} ${entry.model}: ${(err as Error).message}`);
    }
  }
  throw new AllModelsFailed(failures);
}
