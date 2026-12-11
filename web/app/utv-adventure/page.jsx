import CodeSection from "@/components/CodeSection";
import { readSection } from "@/lib/sections";
import { pageMetadata } from "@/lib/seo";
import TrackViewContent from "@/components/TrackViewContent";

export const metadata = pageMetadata({
  title: "Family UTV Experience | Schliesmann Estates",
  description: "UTVs fueled, prepped, and delivered to the cabin. Pre-mapped routes on Wisconsin's Tuscobia Trail with stops at Northwoods favorites.",
  path: "/utv-adventure"
});

// The same questions and answers as the UTV FAQs in sections/utv-adventure.html,
// in the form Google reads. Keep the two in step when one is added or changed.
const FAQ = [
  [
    "How do the UTVs get to the lodge?",
    "Your three-day weekend rental is delivered directly to Nick Lake Lodge, cleaned, fully fueled, and ready to ride. We'll confirm delivery timing with you after booking."
  ],
  [
    "Do we need to plan our own route?",
    "No. Follow our pre-mapped seasonal trail routes in the Polaris Ride Command app. Stops include our favorite local bars, restaurants, and scenic trails."
  ],
  [
    "How long is the Northwoods Loop?",
    "About 40 miles with five stops along the way. A typical ride takes 4 to 6 hours."
  ],
  [
    "Do we need to refuel or return the machines?",
    "No. Just park the machines at the lodge when you're done. We handle cleaning, refueling, and pickup from there."
  ],
  [
    "Is it a good fit for kids and bigger groups?",
    "Yes. Machine accommodations are available, and we make sure everyone in your group has a comfortable ride, from kids to grandparents."
  ],
  [
    "How do we add UTVs to our stay?",
    "Select UTV Adventure in the add-on section when you book and add your group details."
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
  const main = readSection("utv-adventure.html");
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <TrackViewContent name="UTV Adventure" category="experience" />
      <CodeSection {...main} />
    </>
  );
}
