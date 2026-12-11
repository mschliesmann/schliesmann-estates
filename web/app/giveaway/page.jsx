import GiveawayLanding from "@/components/GiveawayLanding";
import { pageMetadata } from "@/lib/seo";

// The Fall Colors Giveaway is over. The page stays live so old Instagram,
// email, and bookmarked links still land somewhere useful: it shows the closed
// state plus a booking CTA. It is pulled from the sitemap and noindexed so
// Google stops treating an expired campaign page as active content.
export const metadata = {
  ...pageMetadata({
    title: "Fall Colors Giveaway | Schliesmann Estates",
    description:
      "The Fall Colors Giveaway has closed and the winner has been notified. A few fall nights are still open at Nick Lake Lodge in Birchwood, Wisconsin.",
    path: "/giveaway",
    image: {
      url: "/images/lake-and-outdoors/dji-20250828172609-0069-d.jpg",
      width: 1200,
      height: 630,
      alt: "Nick Lake Lodge above the lake in Birchwood, Wisconsin"
    }
  }),
  robots: { index: false, follow: true }
};

export default function Page() {
  return <GiveawayLanding />;
}
