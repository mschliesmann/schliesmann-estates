import CodeSection from "@/components/CodeSection";
import { readSection } from "@/lib/sections";

export const metadata = {
  title: "Contact Us Thank You | Schliesmann Estates",
  description: "Thanks for reaching out. We will get back to you shortly.",
  robots: { index: false }
};

/**
 * Ported verbatim from the live Squarespace /contact-us-thank-you code
 * block (extracted 2026-06-11), except absolute schliesmannestates.com
 * links were made relative so they work on the preview domain too.
 * Styles live in globals.css (section 7, .se-thanks).
 */
export default function Page() {
  const main = readSection("contact-us-thank-you.html");
  return <CodeSection {...main} />;
}
