const DOMAIN = /^[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)*\.\p{L}{2,}(:\d+)?([/?#]\S*)?$/u;

/** Adds https:// to an address typed without it (example.com/contact). Anything else comes back unchanged. */
export function webAddress(v: string): string {
  const a = v.trim();
  return DOMAIN.test(a) ? `https://${a}` : a;
}

/** Like webAddress, for a button: a bare email address or phone number also becomes a working link. */
export function buttonLink(v: string): string {
  const a = v.trim();
  if (/^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(a)) return `mailto:${a}`;
  if (/^\+?[\d\s().-]+$/.test(a) && a.replace(/\D/g, "").length >= 7) return `tel:${a.replace(/[^\d+]/g, "")}`;
  return webAddress(a);
}
