# Deploy and set up Zen Articles

About 15 minutes, no coding. You'll end with a site that writes, checks and publishes one guide a day.

## 1. Get a free Postgres database

Pick one:

- **[Neon](https://neon.tech)**: create a project, then copy the connection string from *Connection details* (it starts with `postgres://`).
- **[Supabase](https://supabase.com)**: create a project, then *Project settings → Database → Connection string → URI*. Use the "Transaction pooler" string on Vercel.

Zen Articles creates its tables the first time it runs. Use an empty database, or one where tables starting with `za_` are free.

## 2. Get an AI key

Zen Articles uses **your** AI account. Your key goes in your host's settings; nobody else sees it.

| Provider | Variable | Notes |
|---|---|---|
| [OpenRouter](https://openrouter.ai) | `OPENROUTER_API_KEY` | Hundreds of models, several free. Recommended. |
| [xAI](https://x.ai) | `XAI_API_KEY` | Grok models. |
| OpenAI or any OpenAI-compatible service | `OPENAI_API_KEY` (+ `OPENAI_BASE_URL`) | Groq, Together, DeepSeek, Mistral… set the base URL to their `/v1` endpoint. |
| [Ollama](https://ollama.com) | `OLLAMA_BASE_URL` | A model on your own machine (for self-hosting). |

**Choose your models in Setup → 4. AI models.** Pick a primary model and up to three fallbacks from the list (free, open-source and paid). If the first is slow, busy or fails, the next is tried, so one slow model doesn't stop the daily guide. Use **Save and test** to check each model answers; each test sends one tiny request. You only need the key for each provider you pick.

Optional: `AI_MODEL` picks the model when no models are chosen in Setup (for example `openrouter/auto`, `x-ai/grok-3-mini` or `gpt-4o-mini`). `AI_PROVIDER` picks the provider when you've set more than one key.

**Choosing a model:** a guide is about 1,200 words plus a proofread, so roughly 15,000 tokens a day. A fast, mid-size model is the sweet spot. "Thinking" models are asked to keep their thinking short, but very slow models may need the longer time limit (step 6).

## 3. Deploy

Press **Deploy with Vercel** in the README. Vercel copies the code into your GitHub account and asks for:

| Variable | Example | What it does |
|---|---|---|
| `DATABASE_URL` | `postgres://…` | Your database from step 1 |
| `ADMIN_PASSWORD` | 8+ characters | Signs you in to `/admin` |
| `CRON_SECRET` | 40 random characters | Lets Vercel's scheduler run the daily job; nobody else can |
| `OPENROUTER_API_KEY` | `sk-or-…` | Your AI key from step 2 |
| `SITE_URL` | `https://guides.yoursite.com` | The address of **this app**. Used for guide links, the sitemap, canonical URLs and approval emails |

Then press **Deploy**. When it's done, open `https://your-app.vercel.app/admin`.

> Prefer another host? It's a standard Next.js app: `npm install`, `npm run build`, `npm start`, plus the variables above. Call `GET /api/cron/autopilot` with `Authorization: Bearer <CRON_SECRET>` once or more each morning from any scheduler.

**Your own domain:** in Vercel go to *Settings → Domains* and add `guides.yoursite.com` (or similar). Update `SITE_URL` to match.

## 4. Describe your site (Admin → Setup)

<img src="images/setup.png" alt="Setup page with site details form" width="760">

- **Name, main website, niche, location**: who you are. The main website can differ from the address of this app, which is `SITE_URL`.
- **Who the guides are for**: one sentence, e.g. *homeowners in Dallas–Fort Worth deciding whether to repair or replace a roof*.
- **Voice notes** (optional): anything about tone.

## 5. Add your verified facts

This is what makes Zen Articles different. **Guides may only state prices, dates, phone numbers and links that are in your facts.** Anything else is removed before publishing.

| Kind | Examples |
|---|---|
| Service | Roof repair · Roof replacement · Gutter installation |
| Area served | Plano, TX · Frisco, TX |
| Price | Roof inspection: $150 · Gutter cleaning from $129 |
| Phone | Office: (214) 555-0182 |
| Other fact | Licensed since 2009 · 10-year workmanship warranty · Open Mon–Sat 8–6 |
| Official source | Your state's licensing board, building code pages, manufacturer warranty pages |

Topics are built from your **services** and **areas**, so add those first.

## 6. Optional: give the AI more time (Vercel Pro)

On Vercel's free plan each request can run for up to 300 seconds, which is enough for most models. If your model is slow and you're on Pro:

1. Set `ZEN_TIME_LIMIT_SECONDS=800` in Vercel.
2. In the code, change `export const maxDuration = 300` to `800` in `src/app/api/cron/autopilot/route.ts` (and the admin pages if you write guides by hand with a slow model).

If the proofread doesn't fit in one run, the next scheduled run finishes it. The schedule runs three times each morning.

## 7. Write your first guide

1. **Topics → Find new topics**. Zen Articles asks Google's search suggestions what people type about your services and towns, and ranks the ideas.
2. Press **Write it** on one. It takes 1–5 minutes: draft, proofread, Humanizer, cross-check, self-correction, Google Axis.
3. Read the report at the top of the article. Fix anything listed, tick *"I've read this guide and the facts are right"*, save, and press **Publish**.

## 8. Turn on the autopilot

On the **Dashboard**, choose:

- **Write one a day, I approve**: a fresh guide waits for you every morning.
- **Write and publish one a day**: it publishes by itself when every code check is clean, and waits for you when anything is flagged.

Start with *I approve* for a week, then switch.

## 9. Get notified (optional)

- `NOTIFY_WEBHOOK_URL`: Zen Articles posts `{subject, text}` there. Connect it to Zapier, Make or n8n to get an email, Slack or SMS message.
- Or `RESEND_API_KEY` + `NOTIFY_EMAIL` to email yourself through [Resend](https://resend.com).

## 10. Add your licence

Everything works unlicensed, with a small notice in the admin area. Buy a lifetime licence, then paste the key (it starts with `ZA1.`) in **Setup → Licence**, or set `ZEN_ARTICLES_LICENCE`. One licence covers all your sites.
