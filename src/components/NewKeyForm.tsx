"use client";
import { useActionState } from "react";
import { newApiKey, type KeyState } from "@/app/admin/actions";

export function NewKeyForm() {
  const [s, act, pending] = useActionState<KeyState, FormData>(newApiKey, undefined);
  return (
    <form action={act}>
      <div className="row">
        <label htmlFor="kname" className="sr-only">Key name</label>
        <input id="kname" name="name" placeholder="Name, e.g. Claude Desktop" style={{ flex: 1, minWidth: 200 }} />
        <button className="btn" disabled={pending}>{pending ? "Creating…" : "Create API key"}</button>
      </div>
      {s?.key && <div className="note ok" style={{ marginTop: 12 }} role="status"><strong>Copy this key now. It won&apos;t be shown again.</strong><pre className="key">{s.key}</pre></div>}
    </form>
  );
}
