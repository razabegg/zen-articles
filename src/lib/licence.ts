import "server-only";
import { getSetting } from "./settings";
import { verifyLicence, type Licence } from "./licence-core";

/** The licence entered in Admin → Setup, or ZEN_ARTICLES_LICENCE in the environment. */
export async function currentLicence(): Promise<Licence | null> {
  return verifyLicence(process.env.ZEN_ARTICLES_LICENCE) ?? verifyLicence(await getSetting<string>("licence_key", "").catch(() => ""));
}
