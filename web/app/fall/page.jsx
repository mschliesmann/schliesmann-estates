import FallLanding from "@/components/FallLanding";
import { pageMetadata } from "@/lib/seo";

// Fall special-rates landing page for the Instagram link in bio. Same rates
// and coupon-coded deep links as the Last Stay of the Season email campaign;
// availability is checked live and only open stays are listed.
// Noindexed (and left out of app/sitemap.js) on the giveaway-page precedent:
// a campaign page with prices that retire on October 4 shouldn't linger in
// Google. Flip robots + add to the sitemap if it ever becomes a permanent
// seasonal page.
export const metadata = {
  ...pageMetadata({
    title: "Fall Colors at the Lake | Schliesmann Estates",
    description:
      "Our Fall Colors discounted rates are now live. Full weeks, midweek escapes, and long weekends at Nick Lake Lodge on a secluded Northwoods lake, through October 4.",
    path: "/fall",
    image: {
      url: "/images/fall/fall-og-aerial.jpg",
      width: 1200,
      height: 630,
      alt: "Aerial view of Nick Lake Lodge on secluded Nick Lake"
    }
  }),
  robots: { index: false, follow: true }
};

export default function Page() {
  return <FallLanding />;
}
