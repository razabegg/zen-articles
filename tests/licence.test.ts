import { describe, expect, it } from "vitest";
import { generateKeyPairSync } from "node:crypto";
import { issueLicence, licenceDue, verifyLicence } from "@/lib/licence-core";

describe("licence keys", () => {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const pub = publicKey.export({ type: "spki", format: "der" }).toString("base64");
  const priv = privateKey.export({ type: "pkcs8", format: "der" }).toString("base64");
  it("verifies a key made with the matching private key, offline", () => {
    const key = issueLicence("Buyer@Example.com", priv, "cs_test_1", new Date("2026-12-13T12:00:00Z"));
    expect(verifyLicence(key, pub)).toEqual({ email: "buyer@example.com", issued: "2026-12-13", id: "cs_test_1" });
    expect(issueLicence("buyer@example.com", priv, "cs_test_1", new Date("2026-12-13T12:00:00Z"))).toBe(key);   // same purchase, same key
  });
  it("rejects tampered, foreign and malformed keys", () => {
    const key = issueLicence("a@b.co", priv);
    const [, payload, sig] = key.split(".");
    const forged = `ZA1.${Buffer.from(JSON.stringify({ e: "thief@x.co", i: "2026-01-01" })).toString("base64url")}.${sig}`;
    expect(verifyLicence(forged, pub)).toBeNull();
    const flipped = sig.slice(0, 5) + (sig[5] === "A" ? "B" : "A") + sig.slice(6);              // change one signature character
    expect(verifyLicence(`ZA1.${payload}.${flipped}`, pub)).toBeNull();
    expect(verifyLicence(key)).toBeNull();                 // not signed by the real seller key
    expect(verifyLicence("hello", pub)).toBeNull();
    expect(verifyLicence(null)).toBeNull();
  });
});

describe("who gets a key", () => {
  const session = (product: unknown, extra = {}) => ({ livemode: true, payment_status: "paid", customer_details: { email: "a@b.co" }, line_items: { data: [{ price: { product: product as { id: string; name: string } } }] }, ...extra });
  const zen = { id: "prod_zen", name: "Zen Articles lifetime licence" };
  it("needs a live, paid checkout for Zen Articles", () => {
    expect(licenceDue(session(zen))).toEqual({ due: true, email: "a@b.co" });
    expect(licenceDue(session(zen, { livemode: false }))).toEqual({ due: false, reason: "test" });
    expect(licenceDue(session(zen, { payment_status: "unpaid" }))).toEqual({ due: false, reason: "unpaid" });
    expect(licenceDue(session({ id: "prod_x", name: "Rank and Rent course" }))).toEqual({ due: false, reason: "other_product" });
    expect(licenceDue({ livemode: true, payment_status: "paid", customer_details: { email: "a@b.co" } })).toEqual({ due: false, reason: "other_product" });
  });
  it("uses the product ID when one is set", () => {
    expect(licenceDue(session({ id: "prod_zen", name: "Renamed" }), "prod_zen").due).toBe(true);
    expect(licenceDue(session({ id: "prod_x", name: "Zen Articles mug" }), "prod_zen").due).toBe(false);
  });
});
