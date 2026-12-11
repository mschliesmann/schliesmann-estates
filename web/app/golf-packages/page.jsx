import CodeSection from "@/components/CodeSection";
import { readSection } from "@/lib/sections";
import { pageMetadata } from "@/lib/seo";
import TrackViewContent from "@/components/TrackViewContent";

export const metadata = pageMetadata({
  title: "Golf Packages Near Birchwood, WI | Schliesmann Estates",
  description:
    "Tee times, green fees and a drink ticket at Butternut Hills and Tagalong, minutes from Nick Lake Lodge in Birchwood, Wisconsin. We book it for you.",
  path: "/golf-packages"
});

// The same questions and answers as the Golf FAQs in sections/golf-packages.html,
// in the form Google reads. Keep the two in step when one is added or changed.
const FAQ = [
  [
    "How do we book a round?",
    "Choose your course, group size, and preferred tee time during the booking process."
  ],
  [
    "Who books the tee time?",
    "We do. We coordinate your tee times and settle payment with the course on your group's behalf. No calls or arrangements on your end."
  ],
  [
    "What's included with each round?",
    "18 holes with green fees, a preferred tee time, a drink ticket for each golfer, and a shared cart for every two players."
  ],
  [
    "How far are the courses from the lodge?",
    "Butternut Hills and Tagalong Resort are each about 15 minutes from Nick Lake Lodge."
  ],
  [
    "Can we play both courses?",
    "Yes. Play one, or do both during your stay."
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

export default function Page() {
  const main = readSection("golf-packages.html");
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <TrackViewContent name="Golf Packages" category="experience" />
      <CodeSection {...main} />
    </>
  );
}
