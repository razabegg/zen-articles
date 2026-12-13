/** Shows ?ok= / ?err= messages after a form posts and redirects back. */
export function Notice({ sp }: { sp: Record<string, string | undefined> }) {
  return <>
    {sp.ok && <p className="note ok" role="status">✓ {sp.ok}</p>}
    {sp.err && <p className="note bad" role="alert">{sp.err}</p>}
  </>;
}
