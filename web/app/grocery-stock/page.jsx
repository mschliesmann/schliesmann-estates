import CodeSection from "@/components/CodeSection";
import { readSection } from "@/lib/sections";
import { pageMetadata } from "@/lib/seo";
import TrackViewContent from "@/components/TrackViewContent";

export const metadata = pageMetadata({
  title: "Pre-Arrival Grocery Stock | Schliesmann Estates",
  description:
    "Skip the grocery run. Shop online before your trip and we pick it up and stock the fridge and freezer at Nick Lake Lodge the morning you arrive.",
  path: "/grocery-stock"
});

// The same questions and answers as the Grocery FAQs in sections/grocery-stock.html,
// in the form Google reads. Keep the two in step when one is added or changed.
const FAQ = [
  [
    "Will my food be fresh?",
    "Yes. We pick up your order the morning of your arrival and stock the fridge and freezer that same day. Nothing is picked up early and left sitting."
  ],
  [
    "When do I need to order by?",
    "Place your order and forward the confirmation email to support@schliesmannestates.com at least 72 hours before check-in."
  ],
  [
    "Where do I shop?",
    "Online at Marketplace Foods in Rice Lake. We send you the link after you book, and there is a Marketplace Foods app if you would rather shop on your phone."
  ],
  [
    "Do I need a Marketplace Foods account?",
    "Yes. Marketplace Foods asks you to create a free online account before you check out. It takes about a minute."
  ],
  [
    "What do I choose at checkout?",
    "Choose Pickup, set the store to Marketplace Foods Rice Lake, and pick a morning time slot on your arrival day. If you are asked for a note or who is picking up, enter Nick Lake Lodge."
  ],
  [
    "How do I pay for the groceries?",
    "You pay Marketplace Foods directly when you check out online. The grocery stock experience on your reservation covers our pickup, delivery, and stocking."
  ],
  [
    "What if something is out of stock?",
    "You set your substitution preferences at Marketplace checkout, so you decide whether a similar item is okay or you would rather skip it."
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
  const main = readSection("grocery-stock.html");
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <TrackViewContent name="Grocery Stocking" category="experience" />
      <CodeSection {...main} />
    </>
  );
}
