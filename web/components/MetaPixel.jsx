"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || "";

/**
 * Loads the Meta pixel once for the whole site and fires PageView on every
 * route change. The App Router navigates on the client, so without the
 * pathname effect below only the first page of a session would be counted.
 *
 * Safe no-op when NEXT_PUBLIC_META_PIXEL_ID is unset, which keeps local dev
 * and deploy previews out of the production dataset.
 */
function loadPixel() {
  if (typeof window === "undefined") return false;
  if (!PIXEL_ID) return false;
  if (window.fbq) return true;

  const n = function () {
    n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
  };
  n.push = n;
  n.loaded = true;
  n.version = "2.0";
  n.queue = [];
  window.fbq = n;
  window._fbq = n;

  const s = document.createElement("script");
  s.async = true;
  s.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(s);
  return true;
}

/**
 * Fire a Meta pixel event from anywhere in the app. Never throws, so a blocked
 * or failed pixel can never break a form or a booking.
 *
 *   trackMeta("ViewContent", { content_name: "Nick Lake Lodge" });
 */
export function trackMeta(event, params) {
  try {
    if (!PIXEL_ID || typeof window === "undefined" || !window.fbq) return;
    if (params) window.fbq("track", event, params);
    else window.fbq("track", event);
  } catch {
    /* analytics must never break the page */
  }
}

export default function MetaPixel() {
  const pathname = usePathname();
  const initialised = useRef(false);

  useEffect(() => {
    if (!loadPixel()) return;

    // Init once per session. Re-initing on each route change would make Meta
    // record duplicate PageViews for a single visit.
    if (!initialised.current) {
      window.fbq("init", PIXEL_ID);
      initialised.current = true;
    }
    window.fbq("track", "PageView");
  }, [pathname]);

  return null;
}
