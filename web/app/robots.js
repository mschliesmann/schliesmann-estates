// Generates /robots.txt. Booking-flow and utility pages are kept out of search.
const SITE_URL = "https://schliesmannestates.com";

export default function robots() {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/select-season",
        "/select-package",
        "/select-availability",
        "/group-details",
        "/reservation-details",
        "/reservation-summary",
        "/reservation-confirmation",
        "/contact-us-thank-you"
      ]
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL
  };
}
