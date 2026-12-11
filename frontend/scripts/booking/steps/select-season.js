// Step 1: Select Season — the booking front door.
// Winter 2027 (Jan 1 – Mar 15, 2027) and Summer 2027 (Apr 27 – Sept 13) are open:
// choosing either auto-selects the Signature package and jumps straight to
// Group Details (the package step is intentionally skipped, not removed, while
// packages are paused). The availability step shows that season's calendar.
// The Winter card opens the Ice Fish & Feast page. The Summer card opens the
// summer calendar until the summer offer page launches (SUMMER_OFFER_PAGE
// below). Lodging only, for either season, starts from the "Explore Lodging
// Only" button under the cards and opens the pick-your-dates pages
// (/book/winter, /book/summer), which replaced the old calendar flow for
// lodging on 2026-12-05. The old calendar steps now open only for a live
// personal promo link (see booking-controller.js). Fall 2027 is waitlist only until its prices
// are set: its card, like any card whose season isn't open, goes to the waitlist.
window.stepSelectSeason = function () {
  const root = document.getElementById("se-season-step");
  if (!root) return;

  // Seasons currently open for direct booking.
  const OPEN_SEASONS = ["winter", "summer"];

  // The Summer card opens the summer landing page, the way the Winter card
  // opens Ice Fish & Feast. Set this to "" to send it back to the summer calendar.
  const SUMMER_OFFER_PAGE = "/summer-getaway";   // launched 2026-12-04

  // The Signature inclusions, mirrored from select-package's fallback so the final
  // reservation summary still shows the package perks even though the package screen
  // is skipped.
  const SIGNATURE_FEATURE_GROUPS = [
    {
      label: "ESSENTIALS",
      features: ["Family Lodging", "Coach House & Hot Tub", "SE Clean Guarantee"]
    },
    {
      label: "SIGNATURE PACKAGE PERKS",
      features: ["Self-Guided Fishing"]
    }
  ];

  // Lodging only: week rows and one pop-up, the same as Ice Fish & Feast.
  const LODGING_PAGES = { winter: "/book/winter", summer: "/book/summer?pkg=lodging" };

  let navigationStarted = false;
  // Every time the page is shown, including when the browser's Back button
  // brings it back from its cache, the cards must be clickable again. (This
  // used to run once only, so Back left every card dead.)
  window.addEventListener("pageshow", () => {
    navigationStarted = false;
    if (window.SEBooking && typeof SEBooking.hideBookingLoader === "function") {
      SEBooking.hideBookingLoader();
    }
  });

  // Starts a lodging booking for an open season: Signature package, straight
  // to Group Details.
  function startSeason(season) {
    navigationStarted = true;

    const previousSeason = SEBooking.get("season");
    const previousPackage = SEBooking.get("package");
    if ((previousSeason && previousSeason !== season) || (previousPackage && previousPackage !== "signature")) {
      SEBooking.clear([
        "addOns",
        "addOnCatalog",
        "addOnMeta",
        "checkIn",
        "checkOut",
        "pricingQuote",
        "pricingBreakdown",
        "holdStartedAt",
        "holdPackage",
        "pendingBookingReference",
        "week_id"
      ]);
    }

    SEBooking.setBookingContext({ season: season, packageId: "signature" });
    SEBooking.set("packageFeatureGroups", SIGNATURE_FEATURE_GROUPS);
    SEBooking.set("furthestStep", SEBooking.getStepIndex("group-details"));

    SEBooking.navigateTo(SEBooking.buildBookingUrl("/group-details"));
  }

  // "Book winter lodging only" (on this page and on the Ice Fish & Feast page)
  // arrives as /select-season?lodging=winter and goes straight into the
  // winter lodging flow. The address is tidied first so Back lands on the
  // plain season picker instead of bouncing forward again.
  const lodgingParam = new URLSearchParams(window.location.search || "").get("lodging");
  if (lodgingParam === "winter" || lodgingParam === "summer") {
    try { window.history.replaceState(null, "", "/select-season"); } catch (e) {}
    navigationStarted = true;
    window.location.href = LODGING_PAGES[lodgingParam];
    return;
  }

  // "Explore Lodging Only": opens the two season choices, each of which
  // starts the regular lodging flow for that season.
  const lodgingBtn = root.querySelector("#se-lodging-only-btn");
  const lodgingChoices = root.querySelector("#se-lodging-only-choices");
  if (lodgingBtn && lodgingChoices) {
    lodgingBtn.addEventListener("click", () => {
      const open = lodgingChoices.hidden;
      lodgingChoices.hidden = !open;
      lodgingBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    lodgingChoices.querySelectorAll("[data-lodging]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (navigationStarted) return;
        const page = LODGING_PAGES[btn.dataset.lodging];
        if (page) {
          navigationStarted = true;
          window.location.href = page;
          return;
        }
        startSeason(btn.dataset.lodging);
      });
    });
  }

  root.querySelectorAll(".se-season-card").forEach(card => {
    card.addEventListener("click", () => {
      if (navigationStarted) return;
      const season = card.dataset.season;

      // Winter 2027 is sold as the Family Ice Fish & Feast Winter Getaway, so the
      // Winter card opens that page. Lodging only stays one link away.
      if (season === "winter") {
        navigationStarted = true;
        window.location.href = "/fish-and-feast";
        return;
      }

      if (season === "summer" && SUMMER_OFFER_PAGE) {
        navigationStarted = true;
        window.location.href = SUMMER_OFFER_PAGE;
        return;
      }

      if (OPEN_SEASONS.includes(season)) {
        startSeason(season);
        return;
      }

      // Any season not open for booking routes to the shared waitlist.
      navigationStarted = true;
      SEBooking.set("season", season);
      window.location.href = "/waitlist?season=" + encodeURIComponent(season === "fall" ? "fall-2027" : season);
    });
  });
};
