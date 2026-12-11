import CodeSection from "@/components/CodeSection";
import ContactForm from "@/components/ContactForm";
import { readSection } from "@/lib/sections";
import { pageMetadata } from "@/lib/seo";
import "./contact.css";

export const metadata = pageMetadata({
  title: "Contact Us | Schliesmann Estates",
  description:
    "Message the Schliesmann Estates team or schedule a call. We're happy to help plan your Birchwood, Wisconsin stay.",
  path: "/contact-us"
});

/**
 * Contact page: hero (title, Send a Message + Schedule a Call), the
 * ContactForm (custom, /api/contact + Resend), then the call/email line.
 * Simplified 2026-12-03 to match the experience pages: no eyebrow label,
 * no ornament dividers, form in a plain white card.
 * Page CSS: contact.css.
 */
export default function Page() {
  const hero = readSection("contact-us/hero.html");
  const closer = readSection("contact-us/closer.html");

  return (
    <div className="se-contact-page">
      <CodeSection {...hero} />
      <ContactForm />
      <CodeSection {...closer} />
    </div>
  );
}
