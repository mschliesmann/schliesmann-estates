/**
 * Collapsible summary panel
 * Mounts into #se-itinerary if present on the page.
 * Refreshes automatically whenever SEBooking.set() fires a "se-booking-change" event.
 */

window.SEItinerary = {
  el: null,
  expanded: false,
  bookingChangeListenerBound: false,
  bookingChangeHandler: null,
  clickHandler: null,
  boundEl: null,

  init() {
    const nextEl = document.getElementById("se-itinerary");

    if (this.boundEl && this.clickHandler && this.boundEl !== nextEl) {
      this.boundEl.removeEventListener("click", this.clickHandler);
      this.boundEl = null;
    }

    this.el = nextEl;
    if (!this.el) return;

    if (!this.bookingChangeListenerBound) {
      this.bookingChangeHandler = () => this.render();
      this.clickHandler = (event) => this.handleClick(event);
      window.addEventListener("se-booking-change", this.bookingChangeHandler);
      this.bookingChangeListenerBound = true;
    }

    if (this.clickHandler && this.boundEl !== this.el) {
      this.el.addEventListener("click", this.clickHandler);
      this.boundEl = this.el;
    }

    this.expanded = false;
    this.render();
  },

  render() {
    if (!this.el) return;
    const context  = SEBooking.getBookingContext();
    const pkg      = context.packageId;
    const season   = context.season;
    const adults   = SEBooking.get("adults");
    const children = SEBooking.get("children");
    const pets     = SEBooking.get("pets");
    const checkIn  = SEBooking.get("checkIn");
    const checkOut = SEBooking.get("checkOut");
    const addOnCatalog = Array.isArray(SEBooking.get("addOnCatalog")) ? SEBooking.get("addOnCatalog") : [];

    const items = [];

    if (season) {
      items.push({
        label: "Season",
        value: SEBooking.getSeasonLabel(season),
        href: "/select-availability"
      });
    }

    if (pkg && season && !SEBooking.isDirectSeason(season)) {
      items.push({
        label: "Package",
        value: SEBooking.getPackageLabel(pkg) || pkg,
        href: SEBooking.buildBookingUrl("/select-package")
      });
    }

    if (adults && Number(adults) > 0) {
      const parts = [`${adults} adult${Number(adults) !== 1 ? "s" : ""}`];
      if (Number(children) > 0) parts.push(`${children} child${Number(children) !== 1 ? "ren" : ""}`);
      if (Number(pets) > 0)     parts.push(`${pets} pet${Number(pets) !== 1 ? "s" : ""}`);
      items.push({
        label: "Group Size",
        value: parts.join("<br>"),
        href: "/group-details"
      });
    }

    if (checkIn) {
      const checkInLabel  = formatDisplayDate(checkIn);
      const checkOutLabel = checkOut ? formatDisplayDate(checkOut) : null;
      let value;
      if (checkIn && checkOut) {
        const nights = getNightCount(checkIn, checkOut);
        value = `${checkInLabel} \u2192<br>${checkOutLabel}<br><span class="se-itin-meta se-itin-date-nights">(${nights} night${nights !== 1 ? "s" : ""})</span>`;
      } else {
        value = `${checkInLabel} \u2192<br><span class="se-itin-meta">check-out pending</span>`;
      }
      items.push({
        label: "Dates",
        value,
        href: "/select-availability"
      });
    }

    const addOns = SEBooking.get("addOns");
    if (Array.isArray(addOns) && addOns.length > 0) {
      const addOnTitleById = addOnCatalog.reduce((acc, addOn) => {
        if (addOn?.id) acc[addOn.id] = addOn.itineraryTitle || addOn.title || addOn.id;
        return acc;
      }, {});
      const addOnMeta = SEBooking.get("addOnMeta") || {};
      items.push({
        label: "Add Ons",
        value: addOns.map(id => {
          const title = addOnTitleById[id] || id;
          const meta = addOnMeta[id];
          if (meta) {
            const parts = [];
            const formatMetaDate = (value) => {
              if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
              const [year, month, day] = value.split("-").map(Number);
              const date = new Date(year, month - 1, day);
              if (Number.isNaN(date.getTime())) return "";
              return date.toLocaleDateString("en-US", {
                weekday: "short",
                month: "short",
                day: "numeric"
              });
            };
            const primaryCount = meta.playerCount ?? meta.guestCount ?? meta.riderCount;
            if (primaryCount != null) {
              const primaryUnit = meta.unit
                || (meta.playerCount !== undefined ? "player"
                  : meta.guestCount !== undefined ? "plate"
                  : "rider");
              parts.push(`${primaryCount} ${primaryCount === 1 ? primaryUnit : primaryUnit + "s"}`);
            }
            if (meta.roundCount != null) {
              const secondUnit = meta.secondUnit || "round";
              parts.push(`${meta.roundCount} ${meta.roundCount === 1 ? secondUnit : secondUnit + "s"}`);
            }
            const selectedDate = formatMetaDate(meta.photoDate || meta.golfDate);
            if (selectedDate) parts.push(selectedDate);
            if (meta.golfTime) parts.push(meta.golfTime);
            if (meta.menuSelection) parts.push(meta.menuSelection);
            const metaLabel = parts.join(" · ");
            if (metaLabel) {
              return `<span class="se-itin-addon-line">${title}</span><button class="se-itin-meta se-itin-addon-meta-btn" data-addon-id="${id}" type="button">(${metaLabel})</button>`;
            }
          }
          return `<span class="se-itin-addon-line">${title}</span>`;
        }).join(""),
        href: "/reservation-details"
      });
    }

    // Nothing to show yet
    if (!items.length) {
      this.el.innerHTML = "";
      this.el.className = "se-itin";
      return;
    }

    const count    = items.length;
    const expanded = this.expanded;

    this.el.className = "se-itin" + (expanded ? " se-itin--open" : "");
    this.el.innerHTML = `
      <div class="se-itin-bar">
        <button class="se-itin-toggle" id="se-itin-toggle" type="button" aria-expanded="${expanded}">
          <span class="se-itin-label">Your Booking</span>
          <span class="se-itin-count-badge">${count}</span>
          <span class="se-itin-chevron" aria-hidden="true"></span>
        </button>
      </div>
      ${expanded ? `
        <div class="se-itin-body">
          ${items.map(item => `
            <div class="se-itin-item">
              <span class="se-itin-item-label">${item.label}</span>
              <span class="se-itin-item-value">${item.value}</span>
              <a class="se-itin-item-edit" href="${item.href}">Edit</a>
            </div>
          `).join("")}
        </div>
      ` : ""}
    `;
  },

  handleClick(event) {
    const toggle = event.target.closest(".se-itin-toggle");
    if (toggle && this.el?.contains(toggle)) {
      event.preventDefault();
      this.expanded = !this.expanded;
      this.render();
      return;
    }

    const addonMetaButton = event.target.closest(".se-itin-addon-meta-btn");
    if (addonMetaButton && this.el?.contains(addonMetaButton)) {
      event.preventDefault();
      event.stopPropagation();

      const addonId = addonMetaButton.dataset.addonId;
      if (typeof window.SEAddonDetailEdit === "function") {
        window.SEAddonDetailEdit(addonId);
        return;
      }

      if (normalizeItineraryPath(window.location.pathname) !== "/reservation-details") {
        SEBooking.navigateTo("/reservation-details");
      }
      return;
    }

    const editLink = event.target.closest(".se-itin-item-edit");
    if (editLink && this.el?.contains(editLink)) {
      const targetPath = normalizeItineraryPath(editLink.getAttribute("href"));
      const currentPath = normalizeItineraryPath(window.location.pathname);

      if (targetPath && targetPath === currentPath) {
        event.preventDefault();
      }
    }
  }
};

/* ---------- Helpers ---------- */
function formatDisplayDate(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric"
  });
}

function getNightCount(aStr, bStr) {
  const [ay, am, ad] = aStr.split("-").map(Number);
  const [by, bm, bd] = bStr.split("-").map(Number);
  return Math.round((new Date(by, bm - 1, bd) - new Date(ay, am - 1, ad)) / 86400000);
}

function normalizeItineraryPath(value) {
  const normalized = String(value || "").trim();
  if (!normalized) return "";

  try {
    const url = new URL(normalized, window.location.origin);
    const path = url.pathname.replace(/\/+$/, "");
    return path || "/";
  } catch (error) {
    return normalized.replace(/\/+$/, "") || "/";
  }
}
