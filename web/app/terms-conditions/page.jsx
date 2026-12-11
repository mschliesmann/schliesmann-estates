import CodeSection from "@/components/CodeSection";
import { readSection } from "@/lib/sections";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Terms & Conditions | Schliesmann Estates",
  description:
    "Booking terms and conditions for stays with Schliesmann Estates.",
  path: "/terms-conditions"
});

/**
 * Ported from the live Squarespace /terms-conditions page (extracted
 * 2026-06-11). Body text was native Squarespace rich-text blocks —
 * the text content is verbatim; the prose wrapper styling is ours.
 */
export default function Page() {
  const main = readSection("terms-conditions.html");
  return <CodeSection {...main} />;
}
