import CodeSection from "@/components/CodeSection";
import { readSection } from "@/lib/sections";
import { pageMetadata } from "@/lib/seo";
import TrackViewContent from "@/components/TrackViewContent";

export const metadata = pageMetadata({
  title: "Nick Lake Lodge | Lakefront Rental in Birchwood, WI, Sleeps 16+",
  description:
    "Nick Lake Lodge in Birchwood, Wisconsin sleeps 16+ with four bedrooms and a loft, four baths, its own dock, boats and a game room. Two dogs welcome.",
  path: "/nick-lake-lodge"
});

/**
 * Ported from the live Squarespace /nick-lake-lodge page (extracted and
 * checksum-verified 2026-06-10), rebuilt photos-first 2026-12-03. Hero = the
 * photo with "Explore the Lodge" only (the h1 is kept for search engines but
 * hidden on screen); main = quick facts, then one photo strip per space.
 */
const HERO_BG =
  "/images/lodge/hero/aerial-sunset.jpg";

export default function NickLakeLodge() {
  const heroHeader = readSection("nick-lake-lodge/hero-header.html");
  const scrollNudge = readSection("nick-lake-lodge/scroll-nudge.html");
  const main = readSection("nick-lake-lodge/main.html");

  return (
    <>
      <TrackViewContent name="Nick Lake Lodge" category="property" />

      <section
        aria-label="Nick Lake Lodge"
        style={{
          position: "relative",
          minHeight: "calc(100vh - 72px)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "96px 24px",
          backgroundImage:
            `linear-gradient(rgba(0, 0, 0, 0.22), rgba(0, 0, 0, 0.42)), url("${HERO_BG}")`,
          backgroundSize: "cover",
          backgroundPosition: "center"
        }}
      >
        <CodeSection {...heroHeader} />
        <CodeSection {...scrollNudge} />
      </section>
      <CodeSection {...main} />
    </>
  );
}
