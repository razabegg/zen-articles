# FAQ

**Does it need a coding background?**
No. Deploy with the button, fill in five settings, then use the admin screens. The code is there if you want it.

**What does it cost to run?**
The lifetime licence, plus your AI usage. With free OpenRouter models it can be $0. With paid models a guide usually costs a few cents. Neon, Supabase and Vercel all have free plans that cover a site like this.

**Which AI model should I use?**
A fast, mid-size model. Very large "thinking" models are slower and cost more without much benefit for 1,200-word guides. If drafts time out, pick a faster model or raise the time limit on Vercel Pro.

**Can it make things up?**
The AI can, which is why prices, percentages, dates, phone numbers, experience and warranty claims, and links are cross-checked in code against your facts, and anything unverified is removed before publishing. General statements can't be checked by code, so the AI proofread and your own review still matter. Start in *I approve* mode.

**Will Google penalize AI content?**
Google's guidance targets unhelpful, scaled or deceptive content, however it's made. Zen Articles writes from your real facts, limits the pace, and blocks duplicates and copied text with the Google Axis rules. That lowers risk; nobody can promise rankings.

**Can I edit guides?**
Yes. Drafts are fully editable. Published guides go back to draft with one button, which also takes them offline (on WordPress and GitHub too) until you publish again.

**Can I write guides myself and just use the checks?**
Yes. **Write → Paste a draft**, then **Proofread & check**.

**Does it work with WordPress / Webflow / Shopify?**
WordPress and GitHub-based sites are built in. Others work through the REST API with Zapier, Make or n8n. See [publishing.md](publishing.md).

**Can AI agents use it?**
Yes: MCP server, REST API and OpenAPI. See [agents.md](agents.md).

**What does the licence check send to you?**
Nothing. The key is a signed note checked inside your app with a public key. There's no tracking or phone-home.

**What if I don't buy a licence?**
Everything keeps working. The admin area shows a small "Unlicensed" notice.

**Where's my data?**
In your own database, on your own host. Prompts go to the AI provider you chose, and contain only your business facts and the guide.
