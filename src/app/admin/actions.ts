"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createApiKey, endSession, passwordOk, requireAdmin, revokeApiKey, startSession } from "@/lib/auth";
import { q } from "@/lib/db";
import { setSetting, type AutopilotMode, type PublishTargets } from "@/lib/settings";
import { testModel } from "@/lib/ai";
import { cleanChain, MAX_CHAIN, type ChainEntry } from "@/engine/aichain";
import { verifyLicence } from "@/lib/licence-core";
import { proofreadArticle, publishArticle, refreshTopics, saveArticle, setStatus, skipTopic, writeFromTopic, getArticle, axisFor } from "@/lib/articles";
import { buttonLink, webAddress } from "@/lib/links";
import type { FormResult } from "@/components/KeepForm";
import { parseDraft } from "@/engine/prompt";
import { parseFaqs, readinessProblems } from "@/engine/types";

const back = (path: string, msg: { ok?: string; err?: string }): never => {
  const p = new URLSearchParams();
  if (msg.ok) p.set("ok", msg.ok.slice(0, 300));
  if (msg.err) p.set("err", msg.err.slice(0, 600));
  redirect(`${path}?${p}`);
};
/** Shows a success message without leaving the page, so text typed in the page's other forms stays. */
const saved = (path: string, ok: string): FormResult => { revalidatePath(path); return { ok }; };
const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const lines = (v: string) => v.split(/\r?\n|,/).map((x) => x.trim()).filter(Boolean);

export async function login(fd: FormData) {
  if (!process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.length < 8) back("/admin/login", { err: "Set ADMIN_PASSWORD (8+ characters) in your host's environment settings, then redeploy." });
  if (!passwordOk(s(fd, "password"))) back("/admin/login", { err: "That password isn't right." });
  await startSession();
  redirect("/admin");
}
export async function logout() { await endSession(); redirect("/admin/login"); }

export async function saveProfile(fd: FormData): Promise<FormResult> {
  await requireAdmin();
  const url = webAddress(s(fd, "url")).replace(/\/$/, "");
  if (url && !/^https:\/\/[^\s/]+\.[^\s/]+/.test(url)) return { err: "Your main website must start with https:// (for example https://example.com).", field: "url" };
  const ctaUrl = buttonLink(s(fd, "ctaUrl"));
  if (ctaUrl && !/^(https:\/\/\S+|tel:\+?[\d\s().-]{7,}|mailto:\S+@\S+|\/\S*)$/.test(ctaUrl)) return { err: "The button link should be a web address (https://example.com/contact), a phone number, an email address, or a page on this site starting with /", field: "ctaUrl" };
  await setSetting("profile", {
    name: s(fd, "name"), url, niche: s(fd, "niche"), audience: s(fd, "audience"), location: s(fd, "location"), voice: s(fd, "voice"),
    guidesPath: (s(fd, "guidesPath") || "/guides").replace(/\/$/, "").replace(/^(?!\/)/, "/"),
    allowedDomains: lines(s(fd, "allowedDomains")), extraSeeds: lines(s(fd, "extraSeeds")).slice(0, 30), keywords: lines(s(fd, "keywords")).slice(0, 30),
    ctaText: s(fd, "ctaText").slice(0, 60), ctaUrl,
  });
  return saved("/admin/setup", "Site details saved.");
}

export async function addFact(fd: FormData): Promise<FormResult> {
  await requireAdmin();
  const kind = s(fd, "kind"), label = s(fd, "label"), value = s(fd, "value"), url = webAddress(s(fd, "url"));
  if (!["service", "area", "price", "phone", "fact", "source"].includes(kind)) return { err: "Pick what kind of fact this is." };
  if (!label) return { err: "Give the fact a name.", field: "label" };
  if (url && !/^https:\/\//.test(url)) return { err: "Source links must start with https://", field: "url" };
  await q("INSERT INTO za_facts(kind, label, value, url) VALUES ($1,$2,$3,$4)", [kind, label.slice(0, 200), value.slice(0, 1000), url || null]);
  return saved("/admin/setup", `Added "${label}".`);
}
export async function deleteFact(fd: FormData): Promise<FormResult> {
  await requireAdmin();
  await q("DELETE FROM za_facts WHERE id = $1", [s(fd, "id")]);
  return saved("/admin/setup", "Fact removed.");
}

export async function saveTargets(fd: FormData): Promise<FormResult> {
  await requireAdmin();
  const t: PublishTargets = {
    site: fd.get("site") === "on",
    wordpress: { on: fd.get("wp_on") === "on", url: webAddress(s(fd, "wp_url")).replace(/\/$/, ""), user: s(fd, "wp_user"), status: s(fd, "wp_status") === "draft" ? "draft" : "publish" },
    github: { on: fd.get("gh_on") === "on", repo: s(fd, "gh_repo").replace(/^https:\/\/github\.com\//, "").replace(/\.git$/, ""), branch: s(fd, "gh_branch") || "main", dir: s(fd, "gh_dir") || "content/guides" },
  };
  if (t.wordpress.on && !/^https:\/\//.test(t.wordpress.url)) return { err: "WordPress address must start with https://", field: "wp_url" };
  if (t.github.on && !/^[\w.-]+\/[\w.-]+$/.test(t.github.repo)) return { err: "GitHub repository should look like owner/repo.", field: "gh_repo" };
  if (!t.site && !t.wordpress.on && !t.github.on) return { err: "Pick at least one place to publish." };
  await setSetting("targets", t);
  return saved("/admin/setup", "Publishing settings saved.");
}

const PROVIDERS = ["openrouter", "xai", "openai", "ollama"];

/** Saves the ordered model list from the Setup page. With test=1, also checks each model answers. */
export async function saveAiChain(fd: FormData): Promise<FormResult> {
  await requireAdmin();
  const picked: ChainEntry[] = [];
  for (let i = 0; i < MAX_CHAIN; i++) {
    const pick = s(fd, `pick_${i}`);
    if (!pick) continue;
    if (pick === "custom") {
      const provider = s(fd, `custom_provider_${i}`).toLowerCase();
      const model = s(fd, `custom_model_${i}`).slice(0, 120);
      if (!PROVIDERS.includes(provider) || !model) return { err: `Model ${i + 1}: choose a provider and type a model ID.`, field: `custom_model_${i}` };
      picked.push({ provider, model });
    } else {
      const [provider, ...rest] = pick.split("|");
      if (!PROVIDERS.includes(provider) || !rest.length) return { err: `Model ${i + 1}: that choice isn't recognised.` };
      picked.push({ provider, model: rest.join("|") });
    }
  }
  const chain = cleanChain(picked);
  await setSetting("ai_chain", chain);
  if (!chain.length) return saved("/admin/setup", "No models chosen. The AI settings from your host will be used.");
  if (fd.get("test") !== "1") return saved("/admin/setup", `Saved ${chain.length} model${chain.length > 1 ? "s" : ""}. They are tried in this order.`);
  const results: string[] = [];
  for (const e of chain) {
    const r = await testModel(e);
    results.push(`${r.ok ? "✓" : "✗"} ${e.model}: ${r.detail}`);
  }
  const allOk = results.every((r) => r.startsWith("✓"));
  if (allOk) return saved("/admin/setup", `All ${chain.length} models answered. ${results.join(" · ")}`);
  revalidatePath("/admin/setup");
  return { err: results.join(" · ") };
}

export async function saveLicence(fd: FormData): Promise<FormResult> {
  await requireAdmin();
  const key = s(fd, "licence");
  if (key && !verifyLicence(key)) return { err: "That licence key isn't valid. Copy the whole key, starting with ZA1.", field: "licence" };
  await setSetting("licence_key", key);
  return saved("/admin/setup", key ? "Licence activated. Thank you!" : "Licence removed.");
}

export async function setMode(fd: FormData) {
  await requireAdmin();
  const mode = s(fd, "mode") as AutopilotMode;
  if (!["off", "draft", "publish"].includes(mode)) back("/admin", { err: "Unknown mode." });
  await setSetting("autopilot_mode", mode);
  back("/admin", { ok: "Autopilot mode saved." });
}

export async function findTopics() {
  await requireAdmin();
  const r = await refreshTopics();
  if (r.error) back("/admin/topics", { err: r.error });
  back("/admin/topics", { ok: `Found ${r.found} topic ideas people are searching for.` });
}
export async function writeTopic(fd: FormData) {
  await requireAdmin();
  const id = s(fd, "id");
  const t = (await q<{ id: string; query: string; category: string }>("SELECT id::text, query, category FROM za_topics WHERE id = $1", [id]))[0];
  if (!t) back("/admin/topics", { err: "Topic not found." });
  const r = await writeFromTopic(t, "manual");
  if (r.error || !r.id) back("/admin/topics", { err: `Couldn't write it: ${r.error}` });
  redirect(`/admin/articles/${r.id}?ok=${encodeURIComponent("Draft written, proofread, cross-checked and self-corrected.")}`);
}
export async function skip(fd: FormData) { await requireAdmin(); await skipTopic(s(fd, "id")); revalidatePath("/admin/topics"); }

export async function writeCustom(fd: FormData): Promise<FormResult> {
  await requireAdmin();
  const topic = s(fd, "topic");
  if (topic.length < 5) return { err: "Type the search phrase you want a guide for.", field: "topic" };
  const r = await writeFromTopic({ query: topic, category: s(fd, "category") }, "manual");
  if (r.error || !r.id) return { err: `Couldn't write it: ${r.error}` };
  redirect(`/admin/articles/${r.id}?ok=${encodeURIComponent("Draft written, proofread, cross-checked and self-corrected.")}`);
}
export async function importDraft(fd: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseDraft(s(fd, "draft"));
  if ("error" in parsed) return { err: parsed.error };
  const r = await saveArticle(null, { ...(parsed as Exclude<typeof parsed, { error: string }>) }, "manual");
  if (r.error || !r.id) return { err: r.error ?? "Couldn't save." };
  redirect(`/admin/articles/${r.id}?ok=${encodeURIComponent("Draft saved. Press Proofread & check next.")}`);
}

/** Saves the edit form. The other article buttons send it along, so edits nobody saved yet aren't lost. */
async function saveEdits(id: string, fd: FormData): Promise<FormResult> {
  if (!fd.has("body_md")) return; // a locked guide has nothing to save
  const r = await saveArticle(id, {
    title: s(fd, "title"), slug: s(fd, "slug"), seo_title: s(fd, "seo_title"), meta_description: s(fd, "meta_description"), category: s(fd, "category"),
    format: s(fd, "format") === "landing" ? "landing" : "guide", intro: s(fd, "intro"), body_md: s(fd, "body_md"), faqs: parseFaqs(s(fd, "faqs")).filter((f) => f.q), source_urls: lines(s(fd, "source_urls")).filter((u) => u.startsWith("http")),
    confirmed: fd.get("confirmed") === "on",
  });
  if (r.error) return { err: r.error };
  revalidatePath(`/admin/articles/${id}`);
}
export async function saveArticleAction(fd: FormData): Promise<FormResult> {
  await requireAdmin();
  const id = s(fd, "id");
  const bad = await saveEdits(id, fd);
  if (bad) return bad;
  const a = await getArticle(id);
  const axis = a ? await axisFor(a, id) : null;
  if (a && a.review) await q("UPDATE za_articles SET review = jsonb_set(review, '{problems}', $2::jsonb) WHERE id = $1", [id, JSON.stringify(readinessProblems(a))]);
  return saved(`/admin/articles/${id}`, `Saved.${axis?.blocking ? " Google Axis still has a blocking finding (see the report)." : ""}`);
}
export async function proofreadAction(fd: FormData): Promise<FormResult> {
  await requireAdmin();
  const id = s(fd, "id");
  const bad = await saveEdits(id, fd);
  if (bad) return bad;
  const r = await proofreadArticle(id);
  if (r.error) return { err: r.error };
  back(`/admin/articles/${id}`, { ok: r.review!.passed ? "Proofread, cross-checked and every check passed." : "Checked. See the report for anything left to fix." });
}
export async function publishAction(fd: FormData): Promise<FormResult> {
  await requireAdmin();
  const id = s(fd, "id");
  const bad = await saveEdits(id, fd);
  if (bad) return bad;
  const r = await publishArticle(id, { requireConfirmed: true });
  if (r.problems?.length) return { err: `Not published yet: ${r.problems.join(" · ")}` };
  if (r.error) return { err: r.error };
  const failed = r.results!.filter((x) => !x.ok);
  back(`/admin/articles/${id}`, failed.length ? { err: `Published, but ${failed.map((f) => `${f.target}: ${f.error}`).join("; ")}` } : { ok: `Published to ${r.results!.map((x) => x.target).join(", ")}.` });
}
export async function statusAction(fd: FormData): Promise<FormResult> {
  await requireAdmin();
  const id = s(fd, "id"), to = s(fd, "to") as "draft" | "archived";
  const bad = await saveEdits(id, fd);
  if (bad) return bad;
  const r = await setStatus(id, to);
  if (r.error) return { err: r.error };
  const done = to === "draft" ? "Moved back to draft." : "Archived.";
  if (r.stillLive) back(`/admin/articles/${id}`, { err: `${done} But it is still live on ${r.stillLive.join("; ")}. Remove it there by hand.` });
  back(`/admin/articles/${id}`, { ok: `${done} ${to === "draft" ? "You can edit it now. It stays offline until you publish it again." : "It's offline everywhere it was published."}` });
}

export type KeyState = { key?: string; error?: string } | undefined;
export async function newApiKey(_: KeyState, fd: FormData): Promise<KeyState> {
  await requireAdmin();
  return { key: await createApiKey(s(fd, "name")) };
}
export async function deleteApiKey(fd: FormData) { await requireAdmin(); await revokeApiKey(s(fd, "id")); revalidatePath("/admin/agents"); }
