"use client";
import { useActionState, useEffect, useRef } from "react";
import { unstable_isUnrecognizedActionError as isUnrecognizedActionError, unstable_rethrow } from "next/navigation";

/** What a form action returns. `err` is a refusal, and `field` names the input to fix. An action may also redirect. */
export type FormResult = { ok?: string; err?: string; field?: string } | undefined;

/**
 * A form that keeps what was typed when a save is refused, and shows the reason under the button (or at the bottom of the
 * screen while the button is out of view).
 * React empties a form after its action finishes, so that reset is cancelled when the action failed.
 * `include` is the id of another form to send along, so its unsaved edits are saved by this button too.
 */
export function KeepForm({ action, include, children, ...rest }: { action: (fd: FormData) => Promise<FormResult>; include?: string } & Omit<React.ComponentProps<"form">, "action" | "ref">) {
  const form = useRef<HTMLFormElement>(null);
  const failed = useRef(false);
  const [state, submit] = useActionState<FormResult, FormData>(async (_, fd) => {
    failed.current = false;
    const other = include ? document.getElementById(include) : null;
    if (other instanceof HTMLFormElement) new FormData(other).forEach((v, k) => { if (!fd.has(k)) fd.append(k, v); });
    let r: FormResult;
    try {
      r = await action(fd);
    } catch (e) {
      unstable_rethrow(e); // lets redirects through
      r = {
        err: isUnrecognizedActionError(e)
          ? "Not saved: Zen Articles was updated while this page was open. Your text is still here. Copy anything long, reload the page and save again."
          : "Not saved: the server didn't answer properly. Your text is still here, so try again in a moment.",
      };
    }
    failed.current = !!r?.err;
    return r;
  }, undefined);

  useEffect(() => {
    // A native listener, because React's own onReset doesn't run while React is applying an update.
    const f = form.current!;
    const keep = (e: Event) => { if (failed.current) { failed.current = false; e.preventDefault(); } };
    f.addEventListener("reset", keep);
    return () => f.removeEventListener("reset", keep);
  }, []);
  useEffect(() => {
    const el = state?.field ? form.current?.elements.namedItem(state.field) : null;
    if (el instanceof HTMLElement) el.focus();
  }, [state]);

  return (
    <form {...rest} ref={form} action={submit}>
      {children}
      {state?.ok && <p className="note ok" role="status" style={{ marginTop: 12 }}>✓ {state.ok}</p>}
      {state?.err && <p className="note bad" role="alert" style={{ marginTop: 12, position: "sticky", bottom: 12 }}>{state.err}</p>}
    </form>
  );
}
