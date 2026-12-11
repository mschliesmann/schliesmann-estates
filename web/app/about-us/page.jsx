import CodeSection from "@/components/CodeSection";
import { readSection } from "@/lib/sections";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "About Us | Schliesmann Estates",
  description:
    "The story behind Schliesmann Estates: a family-run luxury vacation destination in Birchwood, Wisconsin, est. 1927.",
  path: "/about-us"
});

// Started as the Squarespace /about-us code block; rebuilt 2026-12-03
// (see the note at the top of sections/about-us.html).
export default function Page() {
  const main = readSection("about-us.html");
  return <CodeSection {...main} />;
}
