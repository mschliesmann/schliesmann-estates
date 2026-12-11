import CodeSection from "@/components/CodeSection";
import { readSection } from "@/lib/sections";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Reviews | Schliesmann Estates",
  description:
    "Read guest reviews of Schliesmann Estates stays at Nick Lake Lodge in Birchwood, Wisconsin.",
  path: "/reviews"
});

/**
 * Ported from the live Squarespace /reviews page (extracted 2026-06-11).
 * Heading was a native Squarespace text block (recreated with identical
 * visible content); the Elfsight All-in-One Reviews embed is verbatim.
 * Elfsight is third-party and survives the Squarespace cancellation.
 */
export default function Page() {
  const main = readSection("reviews.html");
  return <CodeSection {...main} />;
}
