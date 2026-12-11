import { pageMetadata } from "@/lib/seo";
import "@/components/giveaway.css";

// Campaign over: kept live for old links, noindexed and out of the sitemap.
export const metadata = {
  ...pageMetadata({
    title: "Fall Colors Giveaway Official Rules | Schliesmann Estates",
    description:
      "Official rules for the Schliesmann Estates Fall Colors Giveaway. No purchase necessary. Open to legal US residents 25 and older. Entries closed August 19, 2026.",
    path: "/giveaway/rules"
  }),
  robots: { index: false, follow: true }
};

export default function Page() {
  return (
    <div className="se-giveaway-rules">
      <div className="se-giveaway-rules__inner">
        <h1>Fall Colors Giveaway Official Rules</h1>
        <p>
          <strong>Sponsor:</strong> Nick Lake Ventures, LLC, d/b/a Schliesmann Estates,
          Birchwood, Wisconsin.
        </p>

        <h2>No Purchase Necessary</h2>
        <p>
          No purchase or payment of any kind is necessary to enter or win. A purchase
          does not increase your chances of winning. Void where prohibited.
        </p>

        <h2>Eligibility</h2>
        <p>
          Open to legal residents of the United States who are 25 years of age or older
          at the time of entry.
        </p>

        <h2>Entry Period</h2>
        <p>
          The entry period opens when the giveaway post goes live on Instagram and
          closes Wednesday, August 19, 2026 at 11:59 PM Central Time. Entries received
          after the close of the entry period will not be included in the drawing.
        </p>

        <h2>How to Enter</h2>
        <ol>
          <li>
            Follow @obieandsteph, @ovjphotography, and @schliesmannestates on
            Instagram.
          </li>
          <li>Like the giveaway post.</li>
          <li>Tag 2 friends in the comments on the giveaway post.</li>
          <li>
            Complete the entry form at{" "}
            <a href="/giveaway">schliesmannestates.com/giveaway</a>, including your
            Instagram handle. The completed form is your official entry.
          </li>
        </ol>
        <p>
          <strong>Bonus entries:</strong> sharing the giveaway post to your Instagram
          story and tagging @obieandsteph, @ovjphotography, and @schliesmannestates
          earns 5 bonus entries. Tag all three accounts so the Sponsor receives the
          story mention; bonus entries are credited only when the Sponsor can confirm
          the share. Limit one form entry per person and per email address.
        </p>
        <p>
          A valid Instagram handle is required. The Sponsor uses it to confirm the
          follow, tag, and story steps. Entries with a missing, inaccurate, or private
          handle that cannot be verified may be disqualified.
        </p>

        <h2>Winner Selection and Notification</h2>
        <p>
          The winner will be selected by random draw from completed form entries on or
          about August 20, 2026, and will be notified by email. The winner must respond
          within 48 hours and must have completed the follow, like, and tag steps above. If the
          Sponsor cannot verify those steps against the Instagram handle submitted with
          the entry, or if bonus entries were claimed but the story share cannot be
          confirmed, that entry is void and an alternate winner will be drawn. Odds of
          winning depend on the number of eligible entries received.
        </p>

        <h2>Prize</h2>
        <p>
          One winner will receive a free 3-night stay at Nick Lake Lodge in Birchwood,
          Wisconsin for up to 12 guests, including complimentary pre-arrival grocery
          stocking, early check-in, and up to 2 pets staying free. Approximate retail
          value: $4,500.
        </p>
        <p>
          The stay must be booked with a Monday through Wednesday check-in between
          August 25 and October 7, 2026, with all stays ending by October 11, 2026,
          subject to availability from the Sponsor's
          open dates. The prize is non-transferable and has no cash value. No
          substitution except by the Sponsor, who may substitute a prize of equal or
          greater value if necessary. The winner is responsible for any applicable
          taxes and for travel to and from the property.
        </p>

        <h2>General</h2>
        <p>
          By entering, entrants agree to these official rules and to the decisions of
          the Sponsor, which are final and binding in all matters relating to this
          promotion. Completing the entry form signs you up for the Schliesmann Estates
          newsletter; you can unsubscribe at any time.
        </p>
        <p>
          This promotion is in no way sponsored, endorsed or administered by, or
          associated with, Instagram.
        </p>
      </div>
    </div>
  );
}
