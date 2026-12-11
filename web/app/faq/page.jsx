import CodeSection from "@/components/CodeSection";
import { readSection } from "@/lib/sections";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "FAQ | Nick Lake Lodge at Schliesmann Estates",
  description:
    "Answers about Nick Lake Lodge in Birchwood, Wisconsin: how many it sleeps, the lake, what is included, dogs, winter stays and how to book.",
  path: "/faq"
});

// The same questions and answers as sections/faq.html, in the form Google
// reads. Keep the two in step when a question is added or changed.
const FAQ = [
  [
    "How many guests does Nick Lake Lodge sleep?",
    "16+. The lodge has four bedrooms and a loft, 11 beds including 2 pull-out couches, and four baths. Groups over 16 are welcome with our approval."
  ],
  [
    "Where is Nick Lake Lodge?",
    "In Birchwood, Wisconsin, about two and a half hours from Minneapolis."
  ],
  [
    "Is the lake secluded?",
    "Yes. Nick Lake is quiet and very secluded, and the lodge has its own dock."
  ],
  [
    "What comes with the lodge?",
    "Boats, kayaks and life jackets, a fire pit with 12 chairs and all the firewood you can burn, a full-size washer and dryer, and heat and A/C."
  ],
  [
    "Are dogs welcome?",
    "Yes. Up to 2 dogs are welcome."
  ],
  [
    "What can we add to our stay?",
    "UTVs delivered to the lodge, groceries stocked before you arrive, and a family photo session."
  ],
  [
    "What is there to do in winter?",
    "Our Family Ice Fish & Feast Winter Getaway pairs the lodge with turnkey ice fishing and a private chef 5-course dinner, gratuity included."
  ],
  [
    "What is your clean guarantee?",
    "If the lodge is not spotless when you arrive, send us photos and we will refund your cleaning fee."
  ],
  [
    "How do I book?",
    "Pick your season and dates on our booking page. If you have a question first, call or text (715) 600-2447 or email support@schliesmannestates.com."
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
  const main = readSection("faq.html");
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <CodeSection {...main} />
    </>
  );
}
