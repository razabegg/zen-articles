# Zen Articles for rank-and-rent sites

Rank and rent works when a site ranks for local service searches and stays trustworthy enough that a business is happy to rent it. Zen Articles fits that model:

- **Pages that make the phone ring.** Buyer searches (*gutter cleaning cost frisco*, *best gutter company frisco*) become short landing pages with the renter's call-to-action button: Raza Begg SEO, built in.
- **Topics from real local searches.** Seeds combine each service with each town (*gutter cleaning frisco*, *gutter cleaning cost frisco*), so guides target the searches that bring calls.
- **No invented prices or promises.** A renter can't be embarrassed by a guide that quotes a price they don't charge, a guarantee they don't offer, or a phone number that isn't theirs.
- **Steady, safe pace.** One guide a day, and Google Axis blocks scaled-content patterns (duplicate topics across towns, copied sentences, 10+ guides a week).
- **Hands-off.** In *publish* mode a clean guide goes live by itself; you get a one-line notification.

## One deploy per site

Each site gets its own Zen Articles deployment and database, with its own facts, towns and schedule. With Neon or Supabase, a database per site is free. One $1 licence covers all of them.

1. Deploy (see [deploy.md](deploy.md)). Name the Vercel project after the site.
2. In **Setup**, add the niche, the towns as **Area served**, the services, and a placeholder phone number if the site isn't rented yet, or the renter's number once it is.
3. Point `guides.example-site.com` (or the site's own `/guides` path) at the deployment, or publish into the site with **WordPress** or **GitHub**.

## When a site is rented

1. Update the **phone** fact and the **call-to-action button** (Setup) to the renter's number or booking page.
2. Add the renter's real **prices**, **licences** and **warranty terms** as facts. Guides start using them right away.
3. Add the renter's licensing board or manufacturer pages as **official sources**.
4. Older guides that mention a removed fact will fail the cross-check if you move them back to draft and press **Proofread & check**. Self-correction removes the outdated detail.

## Running many sites with an agent

Give one AI agent an API key per site and a short instruction:

> For each site: call `get_site`, then `list_topics`. If there are fewer than 5, call `find_topics`. Write one guide with `write_article`, then `publish_article`. If publishing is refused, fix the listed problems with `update_article` and `check_article`. Never add facts.

See [agents.md](agents.md).
