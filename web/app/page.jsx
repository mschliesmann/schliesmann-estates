import HomeHero from "@/components/HomeHero";
import CodeSection from "@/components/CodeSection";
import { readSection } from "@/lib/sections";
import { pageMetadata } from "@/lib/seo";
import { FISH_FEAST_HOMEPAGE } from "@/lib/fish-feast";

export const metadata = pageMetadata({
  title: "Birchwood WI Luxury Lake House Rental | Schliesmann Estates",
  description:
    "A four-season Northwoods lake house for 16+ guests in Birchwood, Wisconsin. Winter ice fishing weekends, summers on the lake and fall colors on the trails.",
  path: "/"
});

/**
 * Homepage — section order mirrors the live Squarespace /home page:
 *   1. Hero (native video section, rebuilt as JSX in HomeHero)
 *   2. Bridge / trust section        (code block, verbatim)
 *   3. Featured experiences carousel (code block, verbatim)
 *   4. Guest reviews (Elfsight)      (code block, verbatim)
 *   5. Getting to Birchwood          (code block, verbatim)
 *   6. FAQ box linking to /faq       (added 2026-12-03)
 * Winter 2027 only (FISH_FEAST_HOMEPAGE in lib/fish-feast.js): a Ice Fish & Feast
 * section sits right under the hero, then the bridge headline and trust badges
 * with the guest reviews directly under them, then the experiences grid
 * (order set 2026-12-03).
 * The Ice Fish & Feast banner above the hero is site-wide now: it is rendered by
 * app/layout.jsx (components/FishFeastBanner.jsx), not here. Both come out
 * after March 15.
 * Sources extracted + checksum-verified from Squarespace 2026-06-09;
 * originals in squarespace-export/home/, working copies in sections/home/
 * (absolute self-links rewritten to relative).
 */
export default function Home() {
  const bridge = readSection("home/bridge.html");
  const carousel = readSection("home/experiences-carousel.html");
  const reviews = readSection("home/guest-reviews.html");
  const birchwood = readSection("home/getting-to-birchwood.html");
  const faqCta = readSection("home/faq-cta.html");
  const ffPromo = FISH_FEAST_HOMEPAGE ? readSection("home/fish-feast-promo.html") : null;

  return (
    <>
      <HomeHero />
      {ffPromo && <CodeSection {...ffPromo} />}
      <CodeSection {...bridge} />
      <CodeSection {...reviews} />
      <CodeSection {...carousel} />
      <CodeSection {...birchwood} />
      <CodeSection {...faqCta} />
    </>
  );
}
