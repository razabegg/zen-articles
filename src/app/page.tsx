import { redirect } from "next/navigation";
/** The app's own home page simply shows the guides. Most sites link to /guides from their main site instead. */
export default function Home() { redirect("/guides"); }
