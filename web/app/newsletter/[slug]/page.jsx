import Link from "next/link";
import { notFound } from "next/navigation";
import { getAllIssues, getIssueBySlug, markdownToHtml, formatIssueDate } from "@/lib/newsletter";
import { pageMetadata } from "@/lib/seo";
import "@/components/newsletter-archive.css";

// All issues are known at build time; unknown slugs 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return getAllIssues().map((issue) => ({ slug: issue.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const issue = getIssueBySlug(slug);
  if (!issue) return {};
  return pageMetadata({
    title: `${issue.title} | Schliesmann Estates Newsletter`,
    description: issue.description,
    path: `/newsletter/${issue.slug}`,
    ...(issue.heroImage
      ? { image: { url: issue.heroImage, width: 1200, height: 630, alt: issue.heroAlt } }
      : {})
  });
}

export default async function Page({ params }) {
  const { slug } = await params;
  const issue = getIssueBySlug(slug);
  if (!issue) notFound();

  return (
    <article className="se-nl-issue">
      <div className="se-nl-issue__inner">
        <p className="se-nl-issue__eyebrow">Inside the Estates</p>
        <h1 className="se-nl-issue__title">{issue.title}</h1>
        <p className="se-nl-issue__date">{formatIssueDate(issue.date)}</p>

        {issue.heroImage ? (
          <img
            className="se-nl-issue__hero"
            src={issue.heroImage}
            alt={issue.heroAlt}
            width="1200"
            height="630"
          />
        ) : null}

        <div
          className="se-nl-issue__body"
          dangerouslySetInnerHTML={{ __html: markdownToHtml(issue.body) }}
        />

        <div className="se-nl-issue__footer">
          <Link className="se-nl-issue__back" href="/newsletter">
            ← All issues
          </Link>
          <Link className="se-nl-issue__cta" href="/select-season">
            Book Your Stay
          </Link>
        </div>
      </div>
    </article>
  );
}
