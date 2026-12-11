import CodeSection from "@/components/CodeSection";
import TrackViewContent from "@/components/TrackViewContent";
import { readSection } from "@/lib/sections";
import { pageMetadata } from "@/lib/seo";

// Pick your weekend: the second step of the Family Ice Fish & Feast Winter
// Getaway. The guest lands here from "Pick Your Weekend" on /fish-and-feast,
// taps check-in and check-out on a weekend row, and reserves. Markup, styles
// and script live in sections/fish-and-feast-weekends.html, generated with
// the landing page by tools/fish-and-feast/gen.py. A booking step, so it is
// kept out of search results and the sitemap.
export const metadata = {
  ...pageMetadata({
    title: "Pick Your Weekend | Family Ice Fish & Feast Winter Getaway",
    description:
      "Choose your Family Ice Fish & Feast weekend at Nick Lake Lodge in Birchwood, Wisconsin. Eleven winter weekends, January 1 to March 15.",
    path: "/fish-and-feast/weekends",
    image: {
      url: "/images/fish-and-feast/og-fish-and-feast.jpg",
      width: 1200,
      height: 630,
      alt: "Nick Lake Lodge in the snow, Birchwood, Wisconsin"
    }
  }),
  robots: { index: false, follow: true }
};

export default function Page() {
  const main = readSection("fish-and-feast-weekends.html");
  return (
    <>
      <TrackViewContent name="Family Ice Fish & Feast: pick your weekend" category="offer" />
      <CodeSection {...main} />
    </>
  );
}
