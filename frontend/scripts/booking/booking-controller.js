/**
 * GLOBAL CONTROLLER FOR BOOKING PROCESS
 */

const BOOKING_CONTROLLER_MAX_RETRIES = 10;
const BOOKING_CONTROLLER_RETRY_DELAY_MS = 10;
const BOOKING_CONTROLLER_CLIENT_ROUTES = new Set([
  "select-season",
  "select-package",
  "group-details",
  "select-availability",
  "reservation-details",
  "reservation-summary"
]);
let bookingControllerRenderId = 0;

// The old calendar flow (group details, calendar, add-ons, review) was
// replaced on 2026-12-05 by the pick-your-dates pages: /book/winter,
// /book/summer and /fish-and-feast/weekends. Its steps now open only for a
// live personal promo link (/group-details?checkin=...&checkout=...&promo=...),
// which still needs them. Anyone else is sent to the new page for their season.
const BOOKING_CONTROLLER_RETIRED_STEPS = new Set([
  "select-package",
  "group-details",
  "select-availability",
  "reservation-details",
  "reservation-summary"
]);

function redirectRetiredBookingStep() {
  const step = String(window.location.pathname || "").split("/").filter(Boolean)[0] || "";
  if (!BOOKING_CONTROLLER_RETIRED_STEPS.has(step)) return false;
  if (typeof SEBooking.getActivePromo === "function" && SEBooking.getActivePromo()) return false;
  const season = typeof SEBooking.get === "function" ? SEBooking.get("season") : "";
  window.location.replace(season === "summer" ? "/book/summer?pkg=lodging" : season === "winter" ? "/book/winter" : "/select-season");
  return true;
}

function initBookingController(attempt = 0) {
  // Load booking manager
  SEBooking.load();
  SEBooking.initSessionTimeouts(window.location.pathname);
  if (redirectRetiredBookingStep()) return;

  const container = document.getElementById("se-booking");
  if (!container) {
    SEBooking.hideBookingLoader();
    return;
  }

  const route = getBookingControllerRoute(window.location.pathname);
  const templateKey = route.templateKey;
  const functionName = route.functionName;

  const template = window[templateKey];
  const stepFunction = window[functionName];

  if (!template) {
    if (attempt < BOOKING_CONTROLLER_MAX_RETRIES) {
      window.setTimeout(() => initBookingController(attempt + 1), BOOKING_CONTROLLER_RETRY_DELAY_MS);
      return;
    }
    console.warn("No template found:", templateKey);
    SEBooking.hideBookingLoader();
    return;
  }

  if (typeof stepFunction !== "function") {
    if (attempt < BOOKING_CONTROLLER_MAX_RETRIES) {
      window.setTimeout(() => initBookingController(attempt + 1), BOOKING_CONTROLLER_RETRY_DELAY_MS);
      return;
    }
    console.warn("No step function found:", functionName);
    SEBooking.hideBookingLoader();
    return;
  }

  SEBooking.showBookingLoader();
  const renderId = ++bookingControllerRenderId;
  const isCurrentRender = () => renderId === bookingControllerRenderId;
  container.innerHTML = template;

  Promise.resolve()
    .then(() => stepFunction())
    .catch(error => {
      if (isCurrentRender()) {
        console.warn("Booking step render failed:", error);
      }
    })
    .finally(() => {
      if (!isCurrentRender()) return null;
      if (typeof SEItinerary !== "undefined") {
        SEItinerary.init();
      }
      return SEBooking.waitForBookingStepReady();
    })
    .finally(() => {
      if (isCurrentRender()) {
        SEBooking.hideBookingLoader();
        // Land at the top of each step. On a full page load the browser would
        // otherwise restore the previous step's scroll position (e.g. the
        // footer, after scrolling down to click Continue).
        window.scrollTo(0, 0);
      }
    });
}

function getBookingControllerRoute(pathname = "") {
  const path = String(pathname || "").replace(/^\/|\/$/g, "") || "select-season";

  return {
    path,
    templateKey: "TEMPLATE_" + path.replace(/-/g, "_").toUpperCase(),
    functionName: "step" + path
      .split("-")
      .map(w => w.charAt(0).toUpperCase() + w.slice(1))
      .join("")
  };
}

function renderBookingRoute(targetUrl = "") {
  let url;

  try {
    url = new URL(targetUrl, window.location.origin);
  } catch (error) {
    return false;
  }

  if (url.origin !== window.location.origin) return false;

  const route = getBookingControllerRoute(url.pathname);
  if (!BOOKING_CONTROLLER_CLIENT_ROUTES.has(route.path)) return false;
  if (!document.getElementById("se-booking")) return false;
  if (!window[route.templateKey] || typeof window[route.functionName] !== "function") return false;

  const nextPath = `${url.pathname}${url.search}${url.hash}`;
  const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;

  SEBooking.showBookingLoader();

  if (nextPath !== currentPath) {
    window.history.pushState({ seBookingRoute: route.path }, "", nextPath);
  }

  window.scrollTo(0, 0);
  initBookingController();
  return true;
}

window.SERenderBookingRoute = renderBookingRoute;

function scheduleBookingControllerInit() {
  window.setTimeout(initBookingController, 0);
}

// Take manual control of scroll position so the browser doesn't restore the
// previous step's scroll (which left mobile users at the footer of the next step).
if (typeof history !== "undefined" && "scrollRestoration" in history) {
  try { history.scrollRestoration = "manual"; } catch (e) { /* no-op */ }
}

if (!window.SE_BOOKING_POPSTATE_BOUND) {
  window.addEventListener("popstate", () => {
    initBookingController();
  });
  window.SE_BOOKING_POPSTATE_BOUND = true;
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", scheduleBookingControllerInit, { once: true });
} else {
  scheduleBookingControllerInit();
}
