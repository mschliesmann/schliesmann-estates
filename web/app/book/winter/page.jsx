import CodeSection from "@/components/CodeSection";
import TrackViewContent from "@/components/TrackViewContent";
import { readSection } from "@/lib/sections";
import { pageMetadata } from "@/lib/seo";

// Winter lodging only: pick your dates on the Ice Fish & Feast weekend rows at the
// live nightly rate, then reserve in one pop-up.
// Markup, styles and script live in sections/book-winter.html, generated with the
// Ice Fish & Feast pages by tools/fish-and-feast/gen.py. Lodging is priced live
// from the Hostaway calendar and the booking service works the charge out
// again (apis/booking/stay.js). A booking step, so it is kept out of search
// results and the sitemap.
export const metadata = {
  ...pageMetadata({
    title: "Winter Lodging | Pick Your Dates | Nick Lake Lodge",
    description:
      "Book winter lodging at Nick Lake Lodge in Birchwood, Wisconsin. Pick your dates, add your experiences and reserve.",
    path: "/book/winter"
  }),
  robots: { index: false, follow: true }
};

export default function Page() {
  const main = readSection("book-winter.html");
  return (
    <>
      <TrackViewContent name="Winter lodging: pick your dates" category="offer" />
      <CodeSection {...main} />
    </>
  );
}
