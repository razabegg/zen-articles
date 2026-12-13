/** Seller only: make a new signing key pair. Put the public key in src/lib/licence-core.ts; keep the private key secret. */
import { generateKeyPairSync } from "node:crypto";
const { publicKey, privateKey } = generateKeyPairSync("ed25519");
console.log("PUBLIC (put in src/lib/licence-core.ts):\n" + publicKey.export({ type: "spki", format: "der" }).toString("base64"));
console.log("\nPRIVATE (keep secret; set as LICENCE_PRIVATE_KEY where you issue keys):\n" + privateKey.export({ type: "pkcs8", format: "der" }).toString("base64"));
