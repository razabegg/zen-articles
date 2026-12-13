/** Seller only: LICENCE_PRIVATE_KEY=... npm run licence:issue -- buyer@example.com */
import { issueLicence, verifyLicence } from "../src/lib/licence-core";
const email = process.argv[2];
const priv = process.env.LICENCE_PRIVATE_KEY;
if (!email || !priv) { console.error("Usage: LICENCE_PRIVATE_KEY=... npm run licence:issue -- buyer@example.com"); process.exit(1); }
const key = issueLicence(email, priv, `manual-${Date.now()}`);
if (!verifyLicence(key)) { console.error("This private key doesn't match the public key in src/lib/licence-core.ts."); process.exit(1); }
console.log(key);
