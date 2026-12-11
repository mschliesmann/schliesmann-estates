import CodeSection from "@/components/CodeSection";
import { readSection } from "@/lib/sections";
import { pageMetadata } from "@/lib/seo";
import TrackViewContent from "@/components/TrackViewContent";

export const metadata = pageMetadata({
  title: "Professional Family Photography | Schliesmann Estates",
  description: "A professional family photo session during your stay at Nick Lake Lodge, included in Schliesmann Estates packages.",
  path: "/family-photography"
});

// Ported verbatim from the live Squarespace /family-photography code block
// (extracted and checksum-verified 2026-06-10).
export default function Page() {
  const main = readSection("family-photography.html");
  return (
    <>
      <TrackViewContent name="Family Photography" category="experience" />
      <CodeSection {...main} />
    </>
  );
}
