import type { ShareKit as Kit } from "@/engine/rbseo";

const Box = ({ label, text, rows = 6 }: { label: string; text: string; rows?: number }) => (
  <div className="field"><label>{label}</label><textarea readOnly defaultValue={text} rows={rows} style={{ minHeight: 0 }} /></div>
);

/** GEO: drafts for getting this page's answer mentioned where answer engines learn. Posted by hand. */
export function ShareKit({ kit }: { kit: Kit }) {
  return (
    <details className="card">
      <summary>📣 Share kit: Reddit, X, LinkedIn, YouTube Short, Medium</summary>
      <p className="small soft" style={{ marginTop: 10 }}>Raza Begg SEO step 4: answer engines (ChatGPT, Google AI Overviews, Perplexity) learn from high-authority sites. Post these by hand where they genuinely help, follow each community&apos;s rules, and keep the disclosure line. Don&apos;t post the same text in many places.</p>
      <Box label="Reddit: title" text={kit.reddit.title} rows={2} />
      <Box label="Reddit: post" text={kit.reddit.body} rows={10} />
      <Box label="X thread (one post per paragraph)" text={kit.x.join("\n\n")} rows={10} />
      <Box label="LinkedIn" text={kit.linkedin} rows={8} />
      <Box label="YouTube Short: title" text={kit.youtubeShort.title} rows={2} />
      <Box label="YouTube Short: script" text={kit.youtubeShort.script} rows={7} />
      <Box label="YouTube Short: description" text={kit.youtubeShort.description} rows={3} />
      <Box label="Medium (set the canonical link to your page)" text={`${kit.medium.title}\n\n${kit.medium.body}`} rows={10} />
    </details>
  );
}
