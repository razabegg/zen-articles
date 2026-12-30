"use client";
import { unstable_isUnrecognizedActionError as isUnrecognizedActionError } from "next/navigation";

/**
 * Shown instead of a blank "Application error" screen. The usual cause is a page that was open while a new version was
 * deployed: its buttons belong to the old version, so the server no longer knows them. Loading the page again fixes that.
 */
export default function AdminError({ error }: { error: Error & { digest?: string } }) {
  const updated = error.name === "ChunkLoadError" || isUnrecognizedActionError(error as unknown);
  return (
    <main className="wrap narrow" style={{ paddingTop: 60 }}>
      <div className="card" role="alert">
        <h1>{updated ? "Zen Articles was updated" : "Something went wrong"}</h1>
        <p>{updated ? "A new version went live while this page was open, so your last change wasn't saved. Reload the page and enter it again." : "Reload the page and try again. If it keeps happening, check your host's logs."}</p>
        {!updated && <p className="small muted">{error.digest ? `Error number: ${error.digest}` : error.message.slice(0, 300)}</p>}
        <button type="button" className="btn" onClick={() => window.location.reload()}>Reload the page</button>
      </div>
    </main>
  );
}
