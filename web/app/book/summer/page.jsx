import CodeSection from "@/components/CodeSection";
import TrackViewContent from "@/components/TrackViewContent";
import { readSection } from "@/lib/sections";
import { pageMetadata } from "@/lib/seo";

// Summer 2027: pick your week (Tuesday to Monday rows), then choose lodging
// only, Fish & Feast Signature or Fish & Feast All-Inclusive in one pop-up.
// Markup, styles and script live in sections/book-summer.html, generated with the
// Ice Fish & Feast pages by tools/fish-and-feast/gen.py. Lodging is priced live
// from the Hostaway calendar and the booking service works the charge out
// again (apis/booking/stay.js). A booking step, so it is kept out of search
// results and the sitemap.
export const metadata = {
  ...pageMetadata({
    title: "Pick Your Week | Family Fish & Feast Summer Getaway | Nick Lake Lodge",
    description:
      "Choose your summer week at Nick Lake Lodge in Birchwood, Wisconsin. Tuesday to Monday weeks, April 27 to September 13.",
    path: "/book/summer"
  }),
  robots: { index: false, follow: true }
};

export default function Page() {
  const main = readSection("book-summer.html");
  return (
    <>
      <TrackViewContent name="Family Fish & Feast: pick your week" category="offer" />
      <CodeSection {...main} />
    </>
  );
}
