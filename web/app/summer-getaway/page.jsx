import CodeSection from "@/components/CodeSection";
import { readSection } from "@/lib/sections";
import { pageMetadata } from "@/lib/seo";

// Summer 2027 landing page. It mirrors the Family Ice Fish & Feast landing page
// (same generator, tools/fish-and-feast/gen.py, summer blocks of
// template.html). Live since 2026-12-04: the Summer card on Select Your
// Season opens it (SUMMER_OFFER_PAGE in select-season.js). Named Family Fish
// & Feast and priced on 2026-12-05, so it is open to Google and in the
// sitemap (Adam's call, the same day).
export const metadata = {
  ...pageMetadata({
    title: "Family Fish & Feast Summer Getaway | Nick Lake Lodge",
    description: "Family Fish & Feast: a summer week at Nick Lake Lodge in Birchwood, Wisconsin. The whole lodge on a secluded lake, a private chef 5-course dinner, grocery stocking and a family photography session.",
    path: "/summer-getaway"
  }),
  robots: { index: true, follow: true }
};

export default function Page() {
  const main = readSection("summer-getaway.html");
  return <CodeSection {...main} />;
}
