# Raza Begg SEO: conversion-first SEO, AEO and GEO

Zen Articles has the **Raza Begg SEO Skill Framework** built in, as code, next to Google Axis and the Humanizer. The idea is simple: **write for people who are ready to buy, answer them immediately, give them one clear next step, and give AI answer engines something worth citing.**

<img src="images/seo-report.png" alt="Raza Begg SEO report on an article: score 82/100, landing page for a buyer search, with three findings to fix" width="760">

## 1. Warm searchers first

Every topic is classified by **search intent**:

| Intent | Examples | What Zen Articles does |
|---|---|---|
| 🔥 **Warm** (buying or hiring) | *roof repair cost plano*, *best roofing company*, *roof repair quote*, *emergency roof repair*, *roof repair plano* | Ranked first. Written as a **short conversion landing page**. |
| Neutral | *roof repair warranty* | Written as a guide. |
| Cold (learning) | *what is roof flashing*, *roof shingle history* | Ranked lower. Written as a guide, with a note that it's an authority page, not a lead page. |

Strong buying words (*cost, quote, hire, company, best, vs, alternatives, affordable, emergency*) count even inside a question (*how much does roof repair cost* is warm). Service words and town names count when the search isn't a learning question.

Topic research also asks Google about buyer phrasings for each service and town: *best {service}*, *{service} company {town}*, *{service} quote*, *affordable {service}*, *emergency {service}*, *{service} alternatives*.

## 2. Short landing pages for buyers

Warm searches get a **landing page** instead of a long article:

- **500–850 words.** No history lessons, no "in today's world".
- The **title uses the searcher's exact words**.
- The **intro answers in two sentences**, with a verified price, area or fact when there is one. It's shown as a highlighted answer box.
- Sections: what's included or how it works, cost and what affects it (verified prices only), areas served, how to choose a provider, quick answers, and what to do next.
- **Your call to action** sits under the answer, at the end, and as a fixed button on phones.

Guides (for neutral and cold searches) still answer first and end with the call to action.

## 3. One clear next step

Set a **call-to-action button** in **Setup**, for example *Get a free quote* linking to your contact page, or *Call (214) 555-0182* linking to `tel:+12145550182`. It appears on built-in pages, in WordPress posts and in GitHub Markdown (as `cta` and `ctaUrl` in the front matter, plus a link in the text).

**A landing page can't publish without a call to action.** That's the only Raza Begg SEO rule that blocks publishing; the rest is advice with a score.

## 4. The on-page checklist

| Check | Level if it fails |
|---|---|
| Call to action set | High on landing pages (blocks) · Medium on guides |
| Title uses the searcher's words | Medium |
| SEO title uses the searcher's words | Medium |
| Intro answers with the searcher's words (what answer engines quote) | Medium |
| Concise for a buyer (landing pages under 1,000 words) | Medium |
| 2+ FAQ quick answers (also FAQPage structured data) | Medium |
| Buyer searches mention a verified price or area | Medium |
| Answer-first intro (short, no throat-clearing) | Low |
| Meta description uses the search words | Low |
| A heading uses the search words | Low |
| Links to another page on the site | Low |
| Learning search, not a buying one | Low (note) |

The score starts at 100: High −25, Medium −10, Low −4. It appears on the article page, in the daily email and in the `seo_audit` agent tool.

## 5. Technical: crawlable, flat, fast to index

- Clean `/guides/<slug>` URLs, canonical tags, a sitemap, `robots.txt` and `llms.txt`.
- **Related guides** links at the end of every page keep the site flat and help crawlers find everything.
- **IndexNow**: when a page is published on the built-in pages, Zen Articles notifies Bing, Yandex and other IndexNow engines within seconds. Bing's index also feeds several AI answer engines. The key file is served automatically; set `INDEXNOW=off` to disable it.

## 6. AEO and GEO: get cited by AI engines

Answer engines (Google AI Overviews, ChatGPT, Perplexity) quote **short, direct answers** and learn from **high-authority sites**. Zen Articles helps on both fronts:

- **On the page:** answer-first intros, quick-answer FAQs with FAQPage structured data, clear headings.
- **Off the page:** every published page gets a **share kit**, drafts for:
  - **Reddit**: title and post, with a disclosure line;
  - **X**: a thread, every post under 270 characters;
  - **LinkedIn**: a post;
  - **YouTube Shorts**: title, hook, script and description;
  - **Medium**: a summary, with a reminder to set the canonical link to your page.

The share kit is built from the page in code, so it repeats only what the page says. **Post by hand, where it genuinely helps, and follow each community's rules.** Don't paste the same text in many places: communities remove it, and so do search engines.

## 7. Trust and links

Zen Articles doesn't buy or build links. It makes pages worth linking to: specific, verified, and honest about what they don't know. For baseline trust, list the business in the directories that matter for your niche and town, and get links from local partners, suppliers and associations.

## Using it with agents

| Tool | What it does |
|---|---|
| `write_article` | Picks the format from search intent (or pass `format: "landing"` / `"guide"`) |
| `seo_audit` | The checklist above for any page |
| `get_share_kit` | Off-site drafts for a published page |
| `update_article` | Accepts `format` to switch a page between landing page and guide |
