# Contributing

Bug reports and ideas are welcome as GitHub issues. For code:

```bash
npm install
cp .env.example .env.local      # set DATABASE_URL and ADMIN_PASSWORD at least
npm run dev                     # http://localhost:3000/admin
npm test                        # needs Postgres; set TEST_DATABASE_URL for the end-to-end test
npm run typecheck && npm run lint && npm run build
```

- Keep decision-making logic in `src/engine/` as pure, tested functions.
- Checks that decide whether a guide can be published must be code, not AI.
- New checks should only ever remove or flag content, never add facts.

By contributing you agree your contribution is covered by the project's [licence](LICENSE.md).
