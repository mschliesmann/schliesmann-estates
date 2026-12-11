// Centralized per-page metadata builder.
//
// Next.js merges metadata SHALLOWLY: if a page sets `openGraph` or `twitter`,
// it replaces the parent (layout) object entirely rather than deep-merging.
// So every page that wants correct social tags must ship the COMPLETE object.
// This helper builds the full set from one title/description/path so OG and
// Twitter tags stay page-specific without repeating boilerplate on every page.
//
// metadataBase is set on the root layout, so the relative `path` and image URLs
// resolve to absolute non-www URLs (https://schliesmannestates.com/...).

const SITE_NAME = "Schliesmann Estates";

const DEFAULT_OG_IMAGE = {
  url: "/images/og-default.jpg",
  width: 1200,
  height: 630,
  alt: "Nick Lake Lodge at Schliesmann Estates in Birchwood, Wisconsin"
};

export function pageMetadata({ title, description, path = "/", image = DEFAULT_OG_IMAGE }) {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: "en_US",
      url: path,
      title,
      description,
      images: [image]
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image.url]
    }
  };
}
