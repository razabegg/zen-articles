import { describe, it, expect } from "vitest";
import { approvalHtml, approvalText, esc, type ApprovalEmail } from "@/lib/email-html";

const email: ApprovalEmail = {
  headline: "Ready for your approval: <Best & Worst>",
  href: "https://x.test/admin/articles/1",
  buttonLabel: "Review and approve",
  sections: [
    { tone: "ok", title: "Cross-check", items: ["Every price matches"] },
    { tone: "warn", title: "Proofread", items: ["Not done"] },
    { tone: "bad", title: "Before publishing", items: [] },
  ],
};

describe("approval email", () => {
  it("escapes HTML in headline and items", () => {
    expect(esc('<a href="x">&</a>')).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;");
    expect(approvalHtml(email)).toContain("Ready for your approval: &lt;Best &amp; Worst&gt;");
  });
  it("colours boxes by tone and skips empty sections", () => {
    const html = approvalHtml(email);
    expect(html).toContain("#ecfdf5"); // ok green
    expect(html).toContain("#fffbeb"); // warn amber
    expect(html).not.toContain("Before publishing");
  });
  it("has a button to the review link", () => {
    expect(approvalHtml(email)).toContain('href="https://x.test/admin/articles/1"');
  });
  it("plain text carries the same facts", () => {
    const t = approvalText(email);
    expect(t).toContain("Review and approve: https://x.test/admin/articles/1");
    expect(t).toContain("Every price matches");
  });
});
