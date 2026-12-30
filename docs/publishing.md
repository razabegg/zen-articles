# Publishing to your website

Turn on one or more targets in **Admin → Setup → Where to publish**. A guide goes to all of them when it's published.

## Built-in guide pages (`/guides`)

Best for new sites and rank-and-rent sites. Each guide gets:

- a fast, mobile-friendly page with a table of contents, FAQs and sources;
- Article, FAQPage and BreadcrumbList structured data;
- a canonical URL, Open Graph tags and an entry in `/sitemap.xml`;
- a mention in `/llms.txt` for AI assistants.

To put the guides on your main domain, point a subdomain (`guides.yoursite.com`) at the Vercel project, or rewrite `/guides/*` from your main site to it (then set `SITE_URL` to your main site's address, and open the admin at the app's own address).

## WordPress

Zen Articles posts through WordPress's built-in REST API. No plugin needed.

1. In WordPress, go to **Users → Profile → Application Passwords**. Type "Zen Articles" and press **Add New Application Password**. Copy the password.
2. In Vercel, add it as `WORDPRESS_APP_PASSWORD` and redeploy.
3. In **Setup**, tick **WordPress**, enter your site address (`https://yoursite.com`) and your WordPress username, and choose whether posts arrive **published** or as **drafts**.

Guides arrive as posts with the title, slug, excerpt (your meta description) and clean HTML, with FAQs at the end. Re-publishing a guide updates the same post.

*Application passwords need HTTPS. Some security plugins turn the REST API off; allow it for your user if posts fail.*

## GitHub (Next.js, Astro, Hugo, Jekyll, Eleventy…)

Zen Articles commits one Markdown file per guide, with front matter:

```markdown
---
title: "Roof Repair Warning Signs: What to Check Before You Call"
description: "How to spot roof damage from the ground and the attic…"
slug: "roof-repair-warning-signs"
date: "2026-12-13"
category: "problem"
faqs:
  - q: "How much does a roof inspection cost?"
    a: "A roof inspection costs $150 and takes about an hour on most homes."
---
Most roof problems start small…
```

1. Create a fine-grained GitHub token with **Contents: Read and write** on your site's repository only. Add it to Vercel as `GITHUB_TOKEN`.
2. In **Setup**, tick **GitHub**, enter the repository (`you/your-site`), the branch and the folder (for example `content/guides` or `src/content/blog`).

If your host deploys on every push (Vercel, Netlify, Cloudflare Pages), the guide goes live a minute later.

## Taking a guide down

**Back to draft** and **Archive** take a published guide offline everywhere it was sent: the built-in page disappears, the WordPress post becomes a draft, and the GitHub file is deleted. If one of them can't be reached, the article page says where the guide is still live so you can remove it by hand.

## Other platforms

- **Webflow, Shopify, Ghost, Wix**: use the [REST API](agents.md) from Zapier, Make or n8n: run `get_article`, then post the content with that platform's own connector.
- **Anything else**: copy the formatted guide from the admin page.
