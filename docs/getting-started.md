# Getting started: step by step

This takes about 30 minutes and needs no coding. You'll finish with guides on your own domain, written from your verified facts, with a new one ready for you each day.

Keep the tabs for **GitHub**, **Vercel**, your **database** and your **AI provider** open while you work.

---

## Before you start: accounts

You need free accounts for these. Each one takes about two minutes to sign up:

| Account | Used for | Sign up |
|---|---|---|
| GitHub | Holds your copy of the code | [github.com](https://github.com) |
| Vercel | Runs the site | [vercel.com](https://vercel.com) (sign in with GitHub) |
| Neon or Supabase | Stores your guides and settings | [neon.tech](https://neon.tech) or [supabase.com](https://supabase.com) |
| OpenRouter | The AI that writes the guides | [openrouter.ai](https://openrouter.ai) |

You also need your own domain, such as `yoursite.com`, and access to wherever its DNS is managed (for example Cloudflare, GoDaddy or Namecheap).

---

## Step 1: Buy your licence

Zen Articles is free to try. A lifetime licence costs **$1 once** and covers every site you run. You'll paste the key in step 6. Buy it from the link in the [licence section of the README](../README.md#licence).

---

## Step 2: Create your database

1. In **Neon**, create a project. Copy the *connection string* (it starts with `postgres://`).
   - Or in **Supabase**, go to *Project settings → Database → Connection string → URI*. Use the **Transaction pooler** string.
2. Keep it somewhere safe. You'll paste it in step 3.

---

## Step 3: Deploy the site on Vercel

1. Open the [README](../README.md) and press **Deploy with Vercel**.
2. Vercel copies the code into your GitHub account and asks for these values. Paste each one exactly:

| Name | Value |
|---|---|
| `DATABASE_URL` | The connection string from step 2 |
| `ADMIN_PASSWORD` | A password of at least 8 characters. Save it in a password manager. |
| `CRON_SECRET` | 40 random characters (Vercel can generate this for you) |
| `OPENROUTER_API_KEY` | Your key from OpenRouter |
| `SITE_URL` | The address of this app, not your main website, for example `https://guides.yoursite.com` (you can set this now or after step 4) |

3. Press **Deploy** and wait for it to finish.

---

## Step 4: Connect your own domain

This makes the guides appear on your domain, so they help that site rank.

1. In Vercel, open your project and go to **Settings → Domains**.
2. Type a subdomain such as `guides.yoursite.com` and press **Add**. Use a subdomain, not the bare domain, so your current website isn't affected.
3. Vercel shows a **CNAME** record with a target such as `cname.vercel-dns.com`. Copy the name and the target exactly.
4. In your DNS provider, add a new record:
   - **Type:** CNAME
   - **Name:** `guides`
   - **Target:** the value Vercel showed
   - **Proxy (Cloudflare):** turn it **off** (grey cloud, DNS only)
5. Save, then wait a few minutes. Back in Vercel, the domain shows a green tick when it's ready.
6. Go to **Settings → Environment Variables**, change `SITE_URL` to `https://guides.yoursite.com`, then **redeploy**.

---

## Step 5: Sign in to the admin

1. Open `https://guides.yoursite.com/admin/login` (or your `.vercel.app` address if you haven't finished step 4).
2. Sign in with the `ADMIN_PASSWORD` from step 3.

---

## Step 6: Set up the site (Admin → Setup)

Work through the numbered sections on the Setup page:

1. **Your site:** your business name, your main website, the area you serve and who the guides are for.
2. **Verified facts:** add the services, towns, prices, phone numbers and warranties that you can confirm are true. Guides can only state facts that are here.
3. **Where to publish:** choose one.
   - **This app's guide pages** (simplest): articles appear at `/guides` on your domain.
   - **WordPress:** see [docs/publishing.md](publishing.md).
   - **GitHub:** see [docs/publishing.md](publishing.md).
4. **AI:** confirm your AI key is recognised.
5. **Licence:** paste the `ZA1.…` key from step 1 and save. The "Unlicensed copy" notice should disappear.

---

## Step 7: Write your first guide

1. Go to **Topics → Find new topics**. The tool suggests phrases people search for, based on your services and areas.
2. Press **Write it** on one. This takes 1–5 minutes.
3. Read the report at the top of the article. Fix anything it lists.
4. Tick **"I've read this guide and the facts are right"**, save, and press **Publish**.
5. Open `/guides` on your domain to see it live.

---

## Step 8: Turn on the daily autopilot

On the **Dashboard**, choose:

- **Write one a day, I approve:** a new guide waits for you each morning. Start with this for a week.
- **Write and publish one a day:** it publishes on its own when every check passes, and waits for you when anything is flagged.

---

## Step 9: Tell search engines about it (optional)

Submit your site's sitemap in Google Search Console at `https://guides.yoursite.com/sitemap.xml`. The guides are also added to search engines automatically through IndexNow.

---

## If something goes wrong

| What you see | What to do |
|---|---|
| "Application error… server-side exception" | Open Vercel → your project → **Logs**, search for the digest number shown on the page, and read the message. The most common cause is a missing `DATABASE_URL`. |
| "DATABASE_URL isn't set" in the logs | Add `DATABASE_URL` in Environment Variables, then redeploy. |
| Admin password is "not accepted" | Check `ADMIN_PASSWORD` is saved in Vercel and that you redeployed after adding it. |
| Domain says "DNS Change Recommended" or "Invalid configuration" | Check the CNAME name is `guides` and the target matches Vercel exactly. Turn the Cloudflare proxy off. Wait a few minutes, then refresh. |
| Still shows "Unlicensed copy" after pasting the key | Make sure the whole key was pasted, starting with `ZA1.`, with nothing added or removed. |
| "Zen Articles was updated" after pressing a button | You redeployed while the page was open. Reload the page and enter the change again. |
| Environment variable changes don't take effect | Changes only apply after a **redeploy**. Go to **Deployments** and redeploy. |

Every change to a Vercel environment variable needs a redeploy before it works.

---

Need more detail? See [deploy.md](deploy.md) for the technical notes, [publishing.md](publishing.md) for WordPress and GitHub, and [faq.md](faq.md) for common questions.
