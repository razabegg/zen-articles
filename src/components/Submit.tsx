"use client";
import { useFormStatus } from "react-dom";

/** A submit button that shows it's working (AI steps can take a few minutes). */
export function Submit({ children, pending, className = "btn", name, value }: { children: React.ReactNode; pending?: string; className?: string; name?: string; value?: string }) {
  const s = useFormStatus();
  return <button className={className} disabled={s.pending} name={name} value={value}>{s.pending ? pending ?? "Working…" : children}</button>;
}
