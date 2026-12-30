import { describe, expect, it } from "vitest";
import { buttonLink, webAddress } from "@/lib/links";

describe("addresses typed in Setup", () => {
  it("adds https:// to a bare address and leaves the rest alone", () => {
    expect(webAddress(" example.com/contact?a=1 ")).toBe("https://example.com/contact?a=1");
    expect(webAddress("www.example.co.uk")).toBe("https://www.example.co.uk");
    for (const v of ["", "https://example.com", "http://example.com", "ftp://x.com", "javascript:alert(1)", "example", "call us now", "/contact"]) expect(webAddress(v)).toBe(v);
  });
  it("turns a phone number or email address into a button link", () => {
    expect(buttonLink("(214) 555-0182")).toBe("tel:2145550182");
    expect(buttonLink("+1 214.555.0182")).toBe("tel:+12145550182");
    expect(buttonLink("hi@example.com")).toBe("mailto:hi@example.com");
    expect(buttonLink("example.com/contact")).toBe("https://example.com/contact");
    for (const v of ["tel:+12145550182", "mailto:hi@example.com", "/contact", "123", "javascript:alert(1)"]) expect(buttonLink(v)).toBe(v);
  });
});
