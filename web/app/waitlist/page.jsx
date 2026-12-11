import WaitlistForm from "@/components/WaitlistForm";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Join the Waitlist | Schliesmann Estates",
  description:
    "Join the Fall 2027 waitlist for Nick Lake Lodge. Be first to know when new seasons open for booking.",
  path: "/waitlist"
});

export default function Page() {
  return <WaitlistForm />;
}
