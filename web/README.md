# Schliesmann Estates — Next.js frontend (web/)

Next.js frontend for Schliesmann Estates. Scaffolded June 9, 2026.

## What this is

- Next.js App Router (JS, no TypeScript), React 19
- Brand fonts via next/font (Poppins 500 headings, Inter 300 body),
  exposed as --font-heading / --font-body on <html>
- app/globals.css ported from the Squarespace Custom CSS injector
  (../squarespace-export/custom-css.css). Squarespace-specific selectors
  dropped; page-scoped CSS moves into each page as it gets rebuilt.
- components/Nav.jsx + nav.css ported from the Squarespace code injection
  (mobile drawer is React state now, not imperative JS)
- components/Footer.jsx is the site footer, including the newsletter form.

## Booking Flow

The booking runtime source lives in `../frontend/` (scripts, templates,
styles). `scripts/build-booking.mjs` bundles it into
`public/booking/booking-bundle.js` at `predev`/`prebuild` time. The
generated `public/booking/` directory is ignored and should not be edited.

Each booking path is a Next route rendering components/BookingStep.jsx,
which mounts <div id="se-booking"> and lets the existing controller do
what it does today: render by pathname, keep state in sessionStorage,
handle internal step navigation. Stripe success/cancel paths
(/reservation-confirmation, /reservation-summary) exist as routes.

Netlify is the web deploy path. The legacy GCS/Squarespace frontend
workflows have been retired; pushes to `frontend/**` no longer upload
booking assets to the `se-website` bucket.

## Environment variables

- NEXT_PUBLIC_PRICING_API_BASE — optional; overrides the hardcoded
  se-pricing-api Cloud Run URL (use the dev API on preview deploys)
- NEXT_PUBLIC_BOOKING_API_BASE — same for se-booking-api

## Run locally

  npm install
  npm run dev

## Cleanup checklist

1. Continue replacing ported static sections with native React where useful.
2. Remove or archive migration-only `squarespace-export/` artifacts once no
   longer needed for content reference.
3. Full test booking on Netlify preview against dev APIs, then a real one.
4. Confirm redirects for retired `-old` / draft pages still in the sitemap.
