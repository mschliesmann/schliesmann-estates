import CodeSection from "@/components/CodeSection";
import TrackViewContent from "@/components/TrackViewContent";
import { readSection } from "@/lib/sections";
import { pageMetadata } from "@/lib/seo";
import { FISH_FEAST_LIVE, FISH_FEAST_PATH } from "@/lib/fish-feast";

// Family Ice Fish & Feast Winter Getaway ("Ice Fish & Feast" for short) landing page (Winter 2027 offer, 11
// weekends, Jan 1 to Mar 15). Markup, styles and script live in
// sections/fish-and-feast.html, which is generated from the weekend table
// (see the handoff doc). Hidden from search until FISH_FEAST_LIVE is true.
export const metadata = {
  ...pageMetadata({
    title: "Family Ice Fishing & Private Chef Getaway | Birchwood, WI",
    description:
      "A family winter getaway at Nick Lake Lodge in Birchwood, Wisconsin: turnkey ice fishing, a private chef 5-course dinner, and lodging for 16+ guests. Book 3 nights, get your 4th free.",
    path: FISH_FEAST_PATH,
    image: {
      url: "/images/fish-and-feast/og-fish-and-feast.jpg",
      width: 1200,
      height: 630,
      alt: "Nick Lake Lodge in the snow, Birchwood, Wisconsin"
    }
  }),
  robots: FISH_FEAST_LIVE ? { index: true, follow: true } : { index: false, follow: false }
};

export default function Page() {
  const main = readSection("fish-and-feast.html");
  return (
    <>
      <TrackViewContent name="Family Ice Fish & Feast Winter Getaway" category="offer" />
      <CodeSection {...main} />
    </>
  );
}
