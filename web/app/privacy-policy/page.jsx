import CodeSection from "@/components/CodeSection";
import { readSection } from "@/lib/sections";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Privacy Policy | Schliesmann Estates",
  description:
    "How Schliesmann Estates collects, uses, and protects your personal information.",
  path: "/privacy-policy"
});

/**
 * Ported from the live Squarespace /privacy-policy page (extracted
 * 2026-06-11). Body text was native Squarespace rich-text blocks —
 * the text content is verbatim; the prose wrapper styling is ours.
 */
export default function Page() {
  const main = readSection("privacy-policy.html");
  return <CodeSection {...main} />;
}
