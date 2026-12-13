/**
 * A deliberately small, safe Markdown renderer for articles. Everything is HTML-escaped first, so no raw HTML,
 * scripts or event handlers can ever reach the page; only the formatting below is produced.
 *
 * Supported: ## / ### headings, paragraphs, - and 1. lists, > quotes, **bold**, *italic*, [text](url).
 * Links: https:// URLs (opened in a new tab, rel="noopener nofollow") or internal paths starting with "/".
 */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function inline(raw: string): string {
  let s = esc(raw);
  // Links are matched on the escaped text; the URL is re-validated so nothing like javascript: can slip through.
  s = s.replace(/\[([^\]]{1,200})\]\(([^)\s]{1,500})\)/g, (_m, text: string, url: string) => {
    const u = url.replace(/&amp;/g, "&");
    if (/^https:\/\/[^\s"'<>]+$/i.test(u)) return `<a href="${esc(u)}" class="link" target="_blank" rel="noopener nofollow">${text}</a>`;
    if (/^\/(?!\/)[A-Za-z0-9/_\-#?=&.%]*$/.test(u)) return `<a href="${esc(u)}" class="link">${text}</a>`;
    return text;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, "$1<em>$2</em>");
  return s;
}

/** Extract ## headings for an on-page table of contents and anchor ids. */
export function headingId(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "section";
}

export function renderMarkdown(md: string): { html: string; headings: { id: string; text: string }[] } {
  const out: string[] = [];
  const headings: { id: string; text: string }[] = [];
  const used = new Set<string>();
  const blocks = md.replace(/\r\n/g, "\n").split(/\n\s*\n/);
  for (const block of blocks) {
    const b = block.trim();
    if (!b) continue;
    const h = b.match(/^(#{2,3})\s+(.+)$/);
    if (h && !b.includes("\n")) {
      const level = h[1].length;
      let id = headingId(h[2]);
      while (used.has(id)) id += "-x";
      used.add(id);
      if (level === 2) headings.push({ id, text: h[2].trim() });
      out.push(`<h${level} id="${id}">${inline(h[2].trim())}</h${level}>`);
      continue;
    }
    const ls = b.split("\n");
    if (ls.every((l) => /^\s*[-*]\s+/.test(l))) {
      out.push(`<ul>${ls.map((l) => `<li>${inline(l.replace(/^\s*[-*]\s+/, ""))}</li>`).join("")}</ul>`);
      continue;
    }
    if (ls.every((l) => /^\s*\d+[.)]\s+/.test(l))) {
      out.push(`<ol>${ls.map((l) => `<li>${inline(l.replace(/^\s*\d+[.)]\s+/, ""))}</li>`).join("")}</ol>`);
      continue;
    }
    if (ls.every((l) => /^\s*>\s?/.test(l))) {
      out.push(`<blockquote>${inline(ls.map((l) => l.replace(/^\s*>\s?/, "")).join(" "))}</blockquote>`);
      continue;
    }
    out.push(`<p>${inline(ls.join(" "))}</p>`);
  }
  return { html: out.join("\n"), headings };
}
