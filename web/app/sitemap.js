// Generates /sitemap.xml for Google. Add new public pages to PATHS below.
// Newsletter issues are picked up automatically from web/content/newsletter.
import { getAllIssues } from "@/lib/newsletter";
import { FISH_FEAST_LIVE, FISH_FEAST_PATH } from "@/lib/fish-feast";

const SITE_URL = "https://schliesmannestates.com";

const PATHS = [
  "",                          // homepage
  "/nick-lake-lodge",
  "/private-chef-experience",
  "/utv-adventure",
  "/family-photography",
  "/grocery-stock",
  "/golf-packages",
  "/about-us",
  "/contact-us",
  "/faq",
  "/reviews",
  "/newsletter",
  "/waitlist",
  "/privacy-policy",
  "/terms-conditions",
  // Joins the sitemap only once the Ice Fish & Feast page is launched.
  ...(FISH_FEAST_LIVE ? [FISH_FEAST_PATH] : []),
  "/summer-getaway"            // Family Fish & Feast Summer Getaway, open since 2026-12-05
];

export default function sitemap() {
  const lastModified = new Date();
  const pages = PATHS.map((path) => ({
    url: `${SITE_URL}${path}`,
    lastModified,
    changeFrequency: path === "" ? "weekly" : "monthly",
    priority: path === "" ? 1 : 0.7
  }));

  const issues = getAllIssues().map((issue) => ({
    url: `${SITE_URL}/newsletter/${issue.slug}`,
    lastModified: new Date(`${issue.date}T00:00:00Z`),
    changeFrequency: "yearly",
    priority: 0.5
  }));

  return [...pages, ...issues];
}
