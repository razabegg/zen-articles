/**
 * Approval email for the owner: a coloured HTML version and a plain-text
 * fallback built from the same sections, so the two never disagree.
 * Pure (no server-only imports) so it can be tested directly.
 */

export type Tone = "ok" | "warn" | "bad" | "info";

export interface Section {
  tone: Tone;
  title: string;
  items: string[];
}

export interface ApprovalEmail {
  headline: string;
  /** Link the owner clicks: the article in the admin, or the live guide. */
  href: string;
  buttonLabel: string;
  sections: Section[];
}

/** Same palette as the admin notes (globals.css) so the email matches the back office. */
const TONE: Record<Tone, { bg: string; ink: string; border: string }> = {
  ok: { bg: "#ecfdf5", ink: "#065f46", border: "#a7f3d0" },
  warn: { bg: "#fffbeb", ink: "#92400e", border: "#fde68a" },
  bad: { bg: "#fef2f2", ink: "#991b1b", border: "#fecaca" },
  info: { bg: "#eff6ff", ink: "#1e40af", border: "#bfdbfe" },
};

export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function approvalText(e: ApprovalEmail): string {
  const out = [e.headline, "", `${e.buttonLabel}: ${e.href}`];
  for (const s of e.sections) {
    out.push("", s.title, ...s.items.map((i) => `  • ${i}`));
  }
  return out.join("\n");
}

export function approvalHtml(e: ApprovalEmail): string {
  const boxes = e.sections
    .filter((s) => s.items.length)
    .map((s) => {
      const t = TONE[s.tone];
      const items = s.items.map((i) => `<li style="margin:4px 0">${esc(i)}</li>`).join("");
      return `<tr><td style="padding:0 0 12px"><div style="background:${t.bg};color:${t.ink};border:1px solid ${t.border};border-radius:14px;padding:14px 16px">
<div style="font-weight:700;margin-bottom:6px">${esc(s.title)}</div>
<ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.5">${items}</ul>
</div></td></tr>`;
    })
    .join("");
  return `<!doctype html><html><body style="margin:0;background:#F8FAFC;font-family:'Nunito Sans',Arial,sans-serif;color:#0F172A">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F8FAFC;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:20px;padding:24px">
<tr><td style="padding-bottom:16px">
<div style="font-size:20px;font-weight:800;margin-bottom:12px">${esc(e.headline)}</div>
<a href="${esc(e.href)}" style="display:inline-block;background:#2563EB;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:12px">${esc(e.buttonLabel)}</a>
</td></tr>
${boxes}
</table></td></tr></table></body></html>`;
}
