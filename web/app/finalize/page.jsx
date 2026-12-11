import FinalizeHub from "@/components/FinalizeHub";
import { pageMetadata } from "@/lib/seo";
import "./finalize.css";

// Transactional page reached from the booking emails; never indexed.
export const metadata = {
  ...pageMetadata({
    title: "Your Trip Checklist | Schliesmann Estates",
    description:
      "Finalize your Nick Lake Lodge reservation and get everything ready for your stay.",
    path: "/finalize"
  }),
  robots: { index: false, follow: false }
};

export default function FinalizePage() {
  return (
    <div className="se-finalize-page">
      <FinalizeHub />
    </div>
  );
}
