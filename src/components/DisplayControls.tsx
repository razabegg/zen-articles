"use client";
import { useEffect, useState } from "react";

/* Per-visitor display settings. Saved in this browser only (localStorage), applied before first paint
   by the script in app/layout.tsx. "floating" (public pages) sits top-right on wide screens and at the end of the page
   on phones, so it never covers text or the call-to-action bar; in the admin it is part of the header. If storage is blocked, the page still works with the defaults. */
type Theme = "system" | "light" | "dark";
type Text = "standard" | "large" | "xlarge";

const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* storage blocked */ } };

export default function DisplayControls({ floating = false }: { floating?: boolean }) {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<Theme>("system");
  const [text, setText] = useState<Text>("standard");

  useEffect(() => {
    setTheme(((read("za-theme") as Theme) || "system"));
    setText(((read("za-text") as Text) || "standard"));
  }, []);

  const pickTheme = (t: Theme) => {
    setTheme(t);
    write("za-theme", t);
    if (t === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = t;
  };

  const pickText = (s: Text) => {
    setText(s);
    write("za-text", s);
    if (s === "standard") delete document.documentElement.dataset.text;
    else document.documentElement.dataset.text = s;
  };

  const opt = (active: boolean) => `display-opt${active ? " on" : ""}`;

  /* One click: switch between light and dark, based on what the page is showing right now. */
  const isDark = () => {
    const forced = document.documentElement.dataset.theme;
    if (forced) return forced === "dark";
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  };
  const flipTheme = () => pickTheme(isDark() ? "light" : "dark");

  return (
    <div className={`display-ctl${floating ? " floating" : ""}`}>
      <button type="button" className="btn secondary display-toggle" aria-expanded={open} aria-controls="display-panel" onClick={() => setOpen(!open)}>
        Display
      </button>
      <button type="button" className="btn secondary display-toggle" onClick={flipTheme} aria-label="Switch between light and dark mode">
        Light / Dark
      </button>
      {open && (
        <div id="display-panel" className="display-panel card" role="group" aria-label="Display settings">
          <div className="display-group">
            <strong>Theme</strong>
            <div className="row">
              <button type="button" className={opt(theme === "system")} aria-pressed={theme === "system"} onClick={() => pickTheme("system")}>System</button>
              <button type="button" className={opt(theme === "light")} aria-pressed={theme === "light"} onClick={() => pickTheme("light")}>Light</button>
              <button type="button" className={opt(theme === "dark")} aria-pressed={theme === "dark"} onClick={() => pickTheme("dark")}>Dark</button>
            </div>
          </div>
          <div className="display-group">
            <strong>Text size</strong>
            <div className="row">
              <button type="button" className={opt(text === "standard")} aria-pressed={text === "standard"} onClick={() => pickText("standard")}>Standard</button>
              <button type="button" className={opt(text === "large")} aria-pressed={text === "large"} onClick={() => pickText("large")}>Large</button>
              <button type="button" className={opt(text === "xlarge")} aria-pressed={text === "xlarge"} onClick={() => pickText("xlarge")}>Extra large</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
