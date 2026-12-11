import { fileURLToPath } from "node:url";

const PRICING_API =
  process.env.PRICING_API_ORIGIN ||
  "https://se-pricing-api-000000000000.us-central1.run.app";
const BOOKING_API =
  process.env.BOOKING_API_ORIGIN ||
  "https://se-booking-api-000000000000.us-central1.run.app";

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Pin the workspace root so Turbopack never mis-infers it from stray
  // lockfiles outside the repo (breaks local builds; harmless on Netlify).
  turbopack: {
    root: fileURLToPath(new URL(".", import.meta.url))
  },
  async rewrites() {
    // Server-side proxy to the Cloud Run APIs. The browser only ever
    // calls same-origin /api/* paths, so CORS never applies — locally,
    // on Netlify previews, or in production. Same-origin requests are
    // never preflighted, so the booking API's single-origin CORS
    // middleware (403 on unknown-origin OPTIONS) is never triggered.
    // Stripe/Hostaway webhooks still hit Cloud Run directly.
    return [
      { source: "/api/pricing/:path*", destination: `${PRICING_API}/:path*` },
      { source: "/api/booking/:path*", destination: `${BOOKING_API}/:path*` }
    ];
  }
};

export default nextConfig;
