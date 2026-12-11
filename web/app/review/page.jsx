import ReviewForm from "@/components/ReviewForm";
import { pageMetadata } from "@/lib/seo";
import "./review.css";

// Guest review form for DIRECT bookers. Airbnb, Vrbo and Booking.com only
// accept reviews from their own guests, so this is the only review path a
// direct guest has. It is reached from the post-stay email, so it is kept
// out of the sitemap and noindexed. Submissions go to support@ and to the
// Guest Reviews tab of the SE Guestbook; approved ones are added to Elfsight
// by hand under the Schliesmann Estates Direct source. See
// app/api/review/route.js for the full picture.
export const metadata = {
  ...pageMetadata({
    title: "Leave a Review | Schliesmann Estates",
    description:
      "Stayed with us at Nick Lake Lodge? Share a few words and a photo from your trip.",
    path: "/review"
  }),
  robots: { index: false, follow: true }
};

export default function Page() {
  return (
    <div className="se-review-page">
      <section className="se-review-hero">
        <div className="se-review-eyebrow">Nick Lake Lodge</div>
        <h1 className="se-heading">How was your stay?</h1>
        <p className="se-lead">
          A few words about your time at the lake helps the next family decide.
          It takes about a minute, and a photo is welcome.
        </p>
      </section>

      <div className="se-ornament" aria-hidden="true"><span></span></div>

      <ReviewForm />

      <p className="se-review-closer">
        If something was not right during your stay, we would rather hear it directly.
        Call or text <a href="tel:+17156002447">(715) 600-2447</a> or email{" "}
        <a href="mailto:support@schliesmannestates.com">support@schliesmannestates.com</a>.
      </p>
    </div>
  );
}
