# Security

- The admin area uses one password (`ADMIN_PASSWORD`) and a signed, HTTP-only session cookie.
- API keys for agents are random, stored as SHA-256 hashes, shown once, and revocable.
- Licence keys are made only for live payments for the Zen Articles product (seller's copy only).
- The cron endpoint requires `CRON_SECRET`.
- Secrets for publishing (`WORDPRESS_APP_PASSWORD`, `GITHUB_TOKEN`) and AI keys live in environment variables, never in the database.
- Guide Markdown is HTML-escaped before rendering; only https and site-relative links are allowed.

Found a vulnerability? Please open a private security advisory on this repository rather than a public issue.
