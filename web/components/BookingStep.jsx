"use client";

import { useEffect } from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";

/**
 * Mounts the existing vanilla-JS booking flow inside a Next.js route.
 *
 * The booking runtime (manager, controller, step modules, templates) is
 * intentionally untouched: scripts/build-booking.mjs bundles it into
 * /booking/booking-bundle.js for the Netlify-hosted Next.js app. The
 * controller renders into #se-booking based on window.location.pathname,
 * keeps state in sessionStorage ("se_booking"), and handles its own
 * internal step navigation via history.pushState.
 *
 * Why not a React rewrite? 5,000 lines of battle-tested checkout logic
 * (Stripe, Hostaway holds, session timeouts). Phase 1 ports it as-is so
 * risk stays near zero. A React-native rewrite can come later, route by
 * route.
 */
export default function BookingStep() {
  const pathname = usePathname();

  useEffect(() => {
    // Re-render the correct step when navigating between booking routes
    // client-side (the bundle's own auto-init only runs on first load).
    if (typeof window !== "undefined" && typeof window.initBookingController === "function") {
      window.initBookingController();
    }
  }, [pathname]);

  return (
    <>
      {/* API base config must execute before the bundle evaluates.
          Defaults route through the same-origin /api proxy (see
          next.config.mjs rewrites) so CORS never applies. Must be an
          ABSOLUTE URL: the booking runtime constructs requests with
          new URL(API_BASE + path), which throws on relative paths.
          Override with NEXT_PUBLIC_*_API_BASE to hit an API directly. */}
      <script
        dangerouslySetInnerHTML={{
          __html: `
            window.SE_PRICING_API_BASE = ${JSON.stringify(
              process.env.NEXT_PUBLIC_PRICING_API_BASE || ""
            )} || window.location.origin + "/api/pricing";
            window.SE_BOOKING_API_BASE = ${JSON.stringify(
              process.env.NEXT_PUBLIC_BOOKING_API_BASE || ""
            )} || window.location.origin + "/api/booking";
          `
        }}
      />
      <div id="se-booking" />
      {/* The bundle self-initializes on first load (DOMContentLoaded /
          immediate). The useEffect above handles client-side route
          changes after that, so no onLoad hook is needed — avoids a
          duplicate render on first paint. */}
      <Script
        id="se-booking-bundle"
        src="/booking/booking-bundle.js"
        strategy="afterInteractive"
      />
    </>
  );
}
