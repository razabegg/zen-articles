/**
 * Models offered in the Setup dropdown. Model names change often, so every choice has a Test
 * button on the Setup page, and any model not listed can be typed in as a custom model ID.
 *
 *   free   no per-use charge on the provider side (free tiers have limits)
 *   open   open-weight models; run on your own machine or hosted by a provider
 *   paid   pay per use with your own key
 */
export type Tier = "free" | "open" | "paid";
export interface ModelOption { provider: "openrouter" | "xai" | "openai" | "ollama"; model: string; label: string; tier: Tier }

export const TIER_LABEL: Record<Tier, string> = { free: "Free", open: "Open source", paid: "Paid" };

export const MODEL_CATALOG: ModelOption[] = [
  { provider: "openrouter", model: "meta-llama/llama-3.3-70b-instruct:free", label: "Llama 3.3 70B (OpenRouter free)", tier: "free" },
  { provider: "openrouter", model: "google/gemma-3-27b-it:free", label: "Gemma 3 27B (OpenRouter free)", tier: "free" },
  { provider: "openrouter", model: "mistralai/mistral-small-3.1-24b-instruct:free", label: "Mistral Small 3.1 24B (OpenRouter free)", tier: "free" },
  { provider: "ollama", model: "llama3.1", label: "Llama 3.1 (your own machine)", tier: "open" },
  { provider: "ollama", model: "qwen2.5", label: "Qwen 2.5 (your own machine)", tier: "open" },
  { provider: "openrouter", model: "openrouter/auto", label: "OpenRouter auto-router (pay per use)", tier: "paid" },
  { provider: "xai", model: "grok-3-mini", label: "Grok 3 mini (xAI)", tier: "paid" },
  { provider: "openai", model: "gpt-4o-mini", label: "GPT-4o mini (OpenAI)", tier: "paid" },
  { provider: "openai", model: "gpt-4.1-mini", label: "GPT-4.1 mini (OpenAI)", tier: "paid" },
];

export const catalogKey = (o: { provider: string; model: string }) => `${o.provider}|${o.model}`;
