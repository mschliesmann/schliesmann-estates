import CodeSection from "@/components/CodeSection";
import { readSection } from "@/lib/sections";
import { pageMetadata } from "@/lib/seo";
import TrackViewContent from "@/components/TrackViewContent";

export const metadata = pageMetadata({
  title: "Private Chef Dinners at a Northwoods Lake House",
  description:
    "A private chef 5-course dinner prepared on-site in the Coach House at Nick Lake Lodge in Birchwood, Wisconsin. Pick your protein and your night, and Chef Joy builds your menu.",
  path: "/private-chef-experience"
});

// Mirrors the FAQ section in web/sections/private-chef-experience.html. Edit both together.
const FAQ = [
  [
    "How do I add the private chef 5-course dinner to my stay?",
    "It comes with every Family Ice Fish & Feast Winter Getaway. Staying another time? Call or text (715) 600-2447 or email support@schliesmannestates.com and we will add it to your booking."
  ],
  [
    "When does the chef arrive?",
    "Chef Joy and team arrive ahead of your dinner time to prep and set up the Coach House. We will confirm your dinner time with you before your stay."
  ],
  [
    "What does the chef handle?",
    "Everything. The shopping, prep, cooking, serving and cleanup. All you do is come to the table."
  ],
  [
    "How do I get in touch with the chef?",
    "After you book, we send your menu. From there you can email or hop on a call with your chef to go over it together. Questions before then? Call or text us at (715) 600-2447."
  ],
  [
    "Can the chef handle allergies and dietary needs?",
    "Yes. Tell us about any allergies or dietary restrictions when you go over your menu and your chef will plan around them."
  ],
  [
    "Can we change the menu after we book?",
    "Yes. We can change your menu, or anyone's protein, up to 72 hours before your dinner."
  ],
  [
    "How many people does dinner cover?",
    "With Family Ice Fish & Feast, the private chef 5-course dinner covers up to 8 plates. Add a seat at the table for $175, or $55 for kids under 12."
  ],
  [
    "Do we tip the chef?",
    "No. Gratuity for your private chef team is included with your booking."
  ]
];

const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.map(([question, answer]) => ({
    "@type": "Question",
    name: question,
    acceptedAnswer: { "@type": "Answer", text: answer }
  }))
};

// Rebuilt 2026-12-03: hero, Meet Your Chef card, What to Expect (how it works), photo grid.
export default function Page() {
  const main = readSection("private-chef-experience.html");
  return (
    <>
      <TrackViewContent name="Private Chef Experience" category="experience" />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <CodeSection {...main} />
    </>
  );
}
