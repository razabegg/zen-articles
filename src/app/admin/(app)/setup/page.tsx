import { Notice } from "@/components/Notice";
import { addFact, deleteFact, saveLicence, saveProfile, saveTargets } from "../../actions";
import { getFacts, getProfile, getSetting, getTargets } from "@/lib/settings";
import { currentLicence } from "@/lib/licence";
import { BUY_URL } from "@/lib/licence-core";
import { aiConfig } from "@/lib/ai";

const KINDS: { key: string; label: string; hint: string }[] = [
  { key: "service", label: "Service", hint: "What you offer, e.g. Roof repair. Topics are built from these." },
  { key: "area", label: "Area served", hint: "A town or region, e.g. Plano, TX." },
  { key: "price", label: "Price", hint: "e.g. Roof inspection: $150 (only real, current prices)." },
  { key: "phone", label: "Phone", hint: "The number guides may show." },
  { key: "fact", label: "Other fact", hint: "Licences, years in business, warranty terms, hours…" },
  { key: "source", label: "Official source", hint: "A page guides may link to (building code, manufacturer, licensing board)." },
];

export default async function Setup({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const [p, facts, t, licence, savedKey] = await Promise.all([getProfile(), getFacts(), getTargets(), currentLicence(), getSetting<string>("licence_key", "")]);
  const ai = aiConfig();
  return (
    <>
      <h1>Setup</h1>
      <Notice sp={sp} />

      <section className="card" aria-labelledby="site-h">
        <h2 id="site-h">1. Your site</h2>
        <form action={saveProfile}>
          <div className="grid2">
            <div className="field"><label htmlFor="name">Business or site name</label><input id="name" name="name" defaultValue={p.name} placeholder="Example Roofing Co" /></div>
            <div className="field"><label htmlFor="url">Site address</label><input id="url" name="url" type="url" defaultValue={p.url} placeholder="https://example-roofing.com" /></div>
            <div className="field"><label htmlFor="niche">What you do (niche)</label><input id="niche" name="niche" defaultValue={p.niche} placeholder="roof repair and replacement" /></div>
            <div className="field"><label htmlFor="location">Location (blank for national)</label><input id="location" name="location" defaultValue={p.location} placeholder="Dallas–Fort Worth, TX" /></div>
          </div>
          <div className="field"><label htmlFor="audience">Who the guides are for</label><input id="audience" name="audience" defaultValue={p.audience} placeholder="homeowners in Dallas–Fort Worth deciding whether to repair or replace a roof" /></div>
          <div className="grid2">
            <div className="field"><label htmlFor="ctaText">Call-to-action button</label><input id="ctaText" name="ctaText" defaultValue={p.ctaText} placeholder="Get a free quote" maxLength={60} /></div>
            <div className="field"><label htmlFor="ctaUrl">Button link</label><input id="ctaUrl" name="ctaUrl" defaultValue={p.ctaUrl} placeholder="https://example.com/contact or tel:+12145550182" /></div>
          </div>
          <p className="small muted" style={{ marginTop: -6 }}>Shown at the top and bottom of every page (Raza Begg SEO: one clear next step). Landing pages can&apos;t publish without it.</p>
          <div className="field"><label htmlFor="voice">Voice notes (optional)</label><input id="voice" name="voice" defaultValue={p.voice} placeholder="Friendly and practical. Mention that hail season is March to June only if it's in the facts." /></div>
          <details><summary>More options</summary>
            <div className="field" style={{ marginTop: 12 }}><label htmlFor="guidesPath">Where guides live on your site</label><input id="guidesPath" name="guidesPath" defaultValue={p.guidesPath} placeholder="/guides or /blog" /><p className="small muted">Used for links between guides. The built-in pages are always at /guides.</p></div>
            <div className="field"><label htmlFor="allowedDomains">Other sites guides may link to (one per line)</label><textarea id="allowedDomains" name="allowedDomains" defaultValue={p.allowedDomains.join("\n")} placeholder="gaf.com&#10;tdlr.texas.gov" /></div>
            <div className="field"><label htmlFor="extraSeeds">Extra searches to look for topics (one per line)</label><textarea id="extraSeeds" name="extraSeeds" defaultValue={p.extraSeeds.join("\n")} placeholder="hail damage roof&#10;roof insurance claim" /></div>
            <div className="field"><label htmlFor="keywords">Topic words (a topic must contain one; defaults to your niche and services)</label><textarea id="keywords" name="keywords" defaultValue={p.keywords.join("\n")} /></div>
          </details>
          <button className="btn">Save site details</button>
        </form>
      </section>

      <section className="card" id="facts" aria-labelledby="facts-h">
        <h2 id="facts-h">2. Verified facts</h2>
        <p className="soft">Guides may only state prices, dates, phone numbers and links found here. Anything else is removed automatically before publishing. Add only what is true today.</p>
        {facts.length > 0 && (
          <div className="scroll"><table>
            <thead><tr><th>Kind</th><th>Fact</th><th></th></tr></thead>
            <tbody>{facts.map((f) => (
              <tr key={f.id}><td className="small">{KINDS.find((k) => k.key === f.kind)?.label}</td>
                <td><strong>{f.label}</strong>{f.value ? `: ${f.value}` : ""}{f.url && <div className="small"><a href={f.url} target="_blank" rel="noopener nofollow">{f.url}</a></div>}</td>
                <td><form action={deleteFact}><input type="hidden" name="id" value={f.id} /><button className="btn danger" style={{ minHeight: 34, padding: "0 10px" }} aria-label={`Remove ${f.label}`}>Remove</button></form></td></tr>))}</tbody>
          </table></div>
        )}
        <form action={addFact} style={{ marginTop: 14 }}>
          <div className="grid2">
            <div className="field"><label htmlFor="kind">Kind</label><select id="kind" name="kind" defaultValue="service">{KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}: {k.hint}</option>)}</select></div>
            <div className="field"><label htmlFor="label">Name</label><input id="label" name="label" required placeholder="Roof inspection" /></div>
            <div className="field"><label htmlFor="value">Detail (optional)</label><input id="value" name="value" placeholder="$150, takes about an hour" /></div>
            <div className="field"><label htmlFor="furl">Source link (optional)</label><input id="furl" name="url" type="url" placeholder="https://…" /></div>
          </div>
          <button className="btn">Add fact</button>
        </form>
      </section>

      <section className="card" aria-labelledby="pub-h">
        <h2 id="pub-h">3. Where to publish</h2>
        <form action={saveTargets}>
          <p><label style={{ fontWeight: 400 }}><input type="checkbox" name="site" defaultChecked={t.site} /> <strong>This app&apos;s guide pages</strong> at /guides (good for new sites)</label></p>
          <fieldset className="card" style={{ marginBottom: 12 }}>
            <legend><label style={{ fontWeight: 400 }}><input type="checkbox" name="wp_on" defaultChecked={t.wordpress.on} /> <strong>WordPress</strong></label></legend>
            <p className="small soft">In WordPress go to Users → Profile → Application Passwords, create one, and add it to your host&apos;s environment settings as <code>WORDPRESS_APP_PASSWORD</code>. {process.env.WORDPRESS_APP_PASSWORD ? "✓ Password found." : "Not set yet."}</p>
            <div className="grid2">
              <div className="field"><label htmlFor="wp_url">WordPress site address</label><input id="wp_url" name="wp_url" defaultValue={t.wordpress.url} placeholder="https://yoursite.com" /></div>
              <div className="field"><label htmlFor="wp_user">WordPress username</label><input id="wp_user" name="wp_user" defaultValue={t.wordpress.user} /></div>
            </div>
            <div className="field"><label htmlFor="wp_status">Send posts as</label><select id="wp_status" name="wp_status" defaultValue={t.wordpress.status}><option value="publish">Published posts</option><option value="draft">Drafts (you publish in WordPress)</option></select></div>
          </fieldset>
          <fieldset className="card" style={{ marginBottom: 12 }}>
            <legend><label style={{ fontWeight: 400 }}><input type="checkbox" name="gh_on" defaultChecked={t.github.on} /> <strong>GitHub (Markdown files for Next.js, Astro, Hugo…)</strong></label></legend>
            <p className="small soft">Add a fine-grained token with &quot;Contents: read and write&quot; on that repo as <code>GITHUB_TOKEN</code>. {process.env.GITHUB_TOKEN ? "✓ Token found." : "Not set yet."}</p>
            <div className="grid2">
              <div className="field"><label htmlFor="gh_repo">Repository (owner/repo)</label><input id="gh_repo" name="gh_repo" defaultValue={t.github.repo} placeholder="you/your-site" /></div>
              <div className="field"><label htmlFor="gh_branch">Branch</label><input id="gh_branch" name="gh_branch" defaultValue={t.github.branch} /></div>
            </div>
            <div className="field"><label htmlFor="gh_dir">Folder</label><input id="gh_dir" name="gh_dir" defaultValue={t.github.dir} /></div>
          </fieldset>
          <button className="btn">Save publishing settings</button>
        </form>
      </section>

      <section className="card" aria-labelledby="ai-h">
        <h2 id="ai-h">4. AI</h2>
        <p>{ai.provider ? <>✓ Connected: <strong>{ai.provider}</strong>, model <code>{ai.model}</code>.</> : <>Not connected.</>}</p>
        <p className="small soft">Set these in your host&apos;s environment settings: <code>OPENROUTER_API_KEY</code> (or <code>XAI_API_KEY</code>, <code>OPENAI_API_KEY</code> + optional <code>OPENAI_BASE_URL</code>, or <code>OLLAMA_BASE_URL</code>), and optionally <code>AI_MODEL</code>. Your key, your bill: Zen Articles never sees it.</p>
      </section>

      <section className="card" aria-labelledby="lic-h">
        <h2 id="lic-h">5. Licence</h2>
        {licence ? <p className="note ok">✓ Lifetime licence for {licence.email} (issued {licence.issued}).</p>
          : <p className="note warn">Unlicensed. Everything works; a licence removes the notice and supports development. <a href={BUY_URL} target="_blank" rel="noopener">Get a lifetime licence for $1</a>.</p>}
        <form action={saveLicence} className="row">
          <label htmlFor="licence" className="sr-only">Licence key</label>
          <input id="licence" name="licence" defaultValue={savedKey} placeholder="ZA1.…" style={{ flex: 1, minWidth: 220 }} />
          <button className="btn">Save key</button>
        </form>
      </section>
    </>
  );
}
