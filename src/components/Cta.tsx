/** The site's one clear next step (Raza Begg SEO). Renders nothing until a call to action is set in Setup. */
export function Cta({ text, url, big }: { text: string; url: string; big?: boolean }) {
  if (!text || !url) return null;
  const external = url.startsWith("https://");
  return <p style={{ margin: big ? "8px 0 24px" : "24px 0" }}><a className="btn" href={url} {...(external ? { rel: "noopener" } : {})} style={big ? { fontSize: "1.1rem", minHeight: 52 } : undefined}>{text} →</a></p>;
}

/** Fixed bar on phones for landing pages, so the next step is always one tap away. */
export function StickyCta({ text, url }: { text: string; url: string }) {
  if (!text || !url) return null;
  return <div className="sticky-cta"><a className="btn" href={url} style={{ width: "100%", justifyContent: "center" }}>{text}</a></div>;
}
