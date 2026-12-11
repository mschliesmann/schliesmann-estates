import Link from "next/link";
import NewsletterForm from "@/components/NewsletterForm";
import "@/components/newsletter-page.css";
import { pageMetadata } from "@/lib/seo";
import { getAllIssues, formatIssueDate } from "@/lib/newsletter";

const HERO_IMAGE = "/images/lodge/hero/aerial-sunset.jpg";

export const metadata = pageMetadata({
  title: "Newsletter | Schliesmann Estates",
  description:
    "Subscribe to Inside the Estates, the Nick Lake Lodge newsletter. Calendar openings, special offers and what's new at the lodge in Birchwood, Wisconsin.",
  path: "/newsletter",
  image: {
    url: HERO_IMAGE,
    width: 2400,
    height: 1797,
    alt: "Sunset over Nick Lake and the lodge from above"
  }
});

// Photo strip between the signup and the issues. Swap freely; these are the
// same thumbs the lodge page gallery uses.
const STRIP = [
  { src: "/images/lodge/thumb/dock-sunrise.jpg", alt: "The dock and boats at sunrise with mist on Nick Lake" },
  { src: "/images/lodge/thumb/deck-coffee.jpg", alt: "Morning coffee on the deck beside Nick Lake Lodge" },
  { src: "/images/lodge/thumb/firepit-night.jpg", alt: "Fire pit and string lights in front of Nick Lake Lodge at night" },
  { src: "/images/lodge/thumb/dock-chairs.jpg", alt: "Relaxing in chairs on the dock at Nick Lake" },
  { src: "/images/lodge/thumb/utv-trail.jpg", alt: "UTV on a fall trail near Nick Lake Lodge" }
];

// Used when an issue has no heroImage in its frontmatter.
const FALLBACK_CARD_IMAGE = "/images/lodge/thumb/aerial-lake.jpg";

function IssueCard({ issue, featured = false }) {
  return (
    <Link
      className={`se-nl-card${featured ? " se-nl-card--featured" : ""}`}
      href={`/newsletter/${issue.slug}`}
    >
      <span className="se-nl-card__photo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={issue.heroImage || FALLBACK_CARD_IMAGE}
          alt={issue.heroAlt}
          loading="lazy"
        />
      </span>
      <span className="se-nl-card__body">
        <span className="se-nl-card__date">{formatIssueDate(issue.date)}</span>
        <span className="se-nl-card__title">{issue.title}</span>
        <span className="se-nl-card__excerpt">{issue.excerpt}</span>
        <span className="se-nl-card__more">
          Read the issue <span aria-hidden="true">→</span>
        </span>
      </span>
    </Link>
  );
}

export default function Page() {
  const issues = getAllIssues();
  const [latest, ...older] = issues;

  return (
    <div className="se-nl-page">
      <section className="se-nl-hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          className="se-nl-hero__photo"
          src={HERO_IMAGE}
          alt="Sunset over Nick Lake and the lodge from above"
          fetchPriority="high"
        />
        <div className="se-nl-hero__inner">
          <h1 className="se-nl-hero__title">Inside the Estates</h1>
          <p className="se-nl-hero__sub">The Nick Lake Lodge newsletter</p>
          <NewsletterForm />
        </div>
      </section>

      <div className="se-nl-strip" aria-label="Photos from Nick Lake Lodge">
        {STRIP.map(photo => (
          <span className="se-nl-strip__tile" key={photo.src}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.src} alt={photo.alt} loading="lazy" />
          </span>
        ))}
      </div>

      {latest ? (
        <section className="se-nl-issues">
          <h2 className="se-nl-issues__title">Past Issues</h2>
          <p className="se-nl-issues__sub">Catch up on what you missed</p>

          <IssueCard issue={latest} featured />

          {older.length > 0 ? (
            <div className="se-nl-issues__grid">
              {older.map(issue => (
                <IssueCard issue={issue} key={issue.slug} />
              ))}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
