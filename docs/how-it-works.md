# How Zen Articles keeps guides accurate

```mermaid
flowchart LR
  A[Google search suggestions<br/>for your services and towns] --> B[Topic ideas, ranked]
  B --> C[AI draft<br/>from your fact sheet only]
  C --> D[AI proofread<br/>removes unsupported claims]
  D --> E[Humanizer<br/>code]
  E --> F[Cross-check<br/>code]
  F --> G[Self-correction<br/>code, removes only]
  G --> H[Cross-check again]
  H --> I[Google Axis + Raza Begg SEO<br/>code]
  I -->|all clean| J[Publish: /guides, WordPress, GitHub]
  I -->|anything flagged| K[Waits for you,<br/>with the exact list]
```

Two steps use AI (the draft and the proofread). **Everything that decides whether a guide can be published is plain code**, so it behaves the same way every time and is covered by tests.

## 1. Topics people actually search for

Zen Articles builds a small set of searches from your **services** and **areas** (for example *roof repair cost*, *signs you need roof repair*, *roof repair plano*) and asks Google's public autocomplete what people type next. It then:

- drops off-topic searches (jobs, salaries, logins, directories, "near me");
- keeps only searches containing one of your topic words;
- scores earlier suggestions and ones suggested by several searches higher, with a boost for cost and local searches;
- skips anything an existing guide already covers.

## 2. The draft and the fact sheet

The AI gets your **fact sheet** (services, areas, prices, phone numbers, other facts and official sources) and strict writing rules: about 1,200 words, 5–8 sections, short paragraphs, a "What to do next" ending, and **never invent prices, dates, phone numbers, statistics, awards, reviews or guarantees**.

## 3. The proofread

A second AI pass acts as a copy editor and fact-checker. It fixes grammar and wording, compares every claim with the fact sheet, and lists what it changed and removed.

If the proofreader is slow or busy, the next scheduled run tries again. If it still hasn't answered after the last run of the day, or gives an unusable answer, the guide can still publish on the code checks alone, and the notification says so.

## 4. Humanizer (code)

Safe automatic fixes: connector dashes become commas, exclamation points become periods, chatbot leftovers ("Certainly!", "I hope this helps") are removed, and wordy verbs are simplified ("serves as" → "is", "in order to" → "to"). It never changes facts, numbers, names or links. Remaining AI tells (stock words like *delve*, "not just…but" contrasts, staged openers) are listed for you.

## 5. Cross-check (code)

Every item below is compared with your facts:

| Checked | Passes when |
|---|---|
| Prices and amounts (`$150`, `$1,200`, `$10k`) | The same amount appears in your facts |
| Dates (`March 15`, `Jun 30th`) | The same month and day appears in your facts |
| Phone numbers | The same 10 digits appear in your facts |
| Links | Your site, a source in your facts, an allowed domain, or a `.gov`/`.edu` site |
| Links to other guides | That guide is published on this site |

## 6. Self-correction (code, removes only)

What the cross-check flags is **taken out, never replaced with a guess**:

- a sentence with an unverified price, percentage, date, phone number, or experience, warranty or customer-count claim is removed (a heading or title just loses the figure);
- a sentence that gives one service's verified price to another service in your facts is removed;
- the SEO title and meta description are checked the same way;
- a link to an unapproved site keeps its words but loses the link;
- unapproved source links are dropped;
- an SEO title over 65 characters or a meta description over 160 is trimmed at a word.

The guide is then cross-checked again. Because nothing is ever added, a correction can't introduce a new error. A test checks that no new words appear.

## 7. Readiness rules

A guide needs a real title, an SEO title of 65 characters or fewer, a meta description of 70–160 characters, an introduction, at least 900 words, no padding (under 20% repeated sentences), valid source links, and no promises or pressure ("guaranteed", "act now", "#1 in town", invented testimonials).

## 8. Google Axis (code)

Google's published spam and helpful-content guidance, as rules. Each finding has a level and the evidence behind it:

| Rule | Level |
|---|---|
| Promises or claims you can't support | Critical |
| Near-duplicate topic of another guide | High |
| Near-duplicate content (5-word phrase overlap) | High |
| Sentences copied from other guides | High (5+) / Medium (2+) |
| Unsourced "studies show" / "experts agree" | High |
| Publishing 10+ guides in 7 days | High |
| Statistic without a source | Medium |
| Thin on specifics / low novelty | Medium |
| Exaggerated title | Medium |
| Reads as AI-written | Medium / Low |

**Critical and High findings block publishing**, for people and AI agents alike.

## 9. Raza Begg SEO (code)

Search intent decides the page type: buyer searches become short conversion landing pages, learning searches become guides. A scored checklist covers the searcher's words, answer-first intros, the call to action, FAQs and internal links. A landing page without a call to action can't publish. See [raza-begg-seo.md](raza-begg-seo.md).

## 10. Publishing

When a guide passes, Zen Articles publishes it to every target you turned on, refreshes the `/guides` list and the sitemap straight away, and notifies IndexNow engines. Built-in pages include Article, FAQPage and BreadcrumbList structured data, canonical URLs and Open Graph tags.
