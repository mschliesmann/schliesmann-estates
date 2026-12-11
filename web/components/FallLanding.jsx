"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { trackMeta } from "./MetaPixel";
import "./fall.css";

/**
 * Fall Colors at the Lake — special-rates landing page ("/fall"). Built for
 * the Instagram link in bio: nearly all traffic is mobile. Every remaining
 * 2026 stay is sold at the same special rate (and the same coupon-coded deep
 * link) as the Last Stay of the Season email campaign; the booking flow skips
 * date selection and applies the rate automatically.
 *
 * Availability is live: the page reads the same public Hostaway-backed
 * endpoint the booking flow uses (same-origin via the /api/booking rewrite)
 * and HIDES any stay with a booked night or a past check-in — only open
 * stays are listed, per Adam's call. A group with nothing open disappears
 * (hero door and nav chip included); when everything is gone the page shows
 * a Book Your Stay CTA into the season picker instead (Winter 2026/27 and
 * Summer 2027 are open). Cards wait for the availability response
 * (3s cap) so sold stays never flash in; on error the page fails open and
 * the booking flow stays the source of truth.
 *
 * PRICES ARE FROZEN with the campaign (see LAST_STAY_PROMO_STAYS in
 * apis/booking/index.js): `price` must match the backend table exactly, and
 * `rack` is the Hostaway calendar total for the stay's nights. If either
 * table changes, change it everywhere.
 */

const AVAILABILITY_PATH = "/api/booking/public/availability";
const SEASON_START = "2026-08-25";
const SEASON_END = "2026-10-08"; // day after the Oct 7 final check-out

const GROUPS = [
  {
    key: "weeks",
    title: "Stay the Week",
    doorTitle: "A Full Week",
    doorNote: "6 nights",
    accent: "accent-rust",
    flip: false,
    photo: { src: "/images/fall/fall-misty-dock.jpg", alt: "Morning mist over Nick Lake from the dock" },
    stays: [
      { code: "SE-LONG25", checkIn: "2026-08-25", checkOut: "2026-08-30", label: "Tue, Aug 25 – Sun, Aug 30", nights: 5, rack: 4213, price: 3200 },
      { code: "SE-FULL14", checkIn: "2026-09-14", checkOut: "2026-09-20", label: "Mon, Sept 14 – Sun, Sept 20", nights: 6, rack: 5283, price: 3675 },
      { code: "SE-FULL21", checkIn: "2026-09-21", checkOut: "2026-09-27", label: "Mon, Sept 21 – Sun, Sept 27", nights: 6, rack: 5313, price: 3700 },
      { code: "SE-FULL28", checkIn: "2026-09-28", checkOut: "2026-10-04", label: "Mon, Sept 28 – Sun, Oct 4", nights: 6, rack: 6114, price: 4250 }
    ]
  },
  {
    key: "midweeks",
    title: "Midweek Escapes",
    doorTitle: "A Midweek Escape",
    doorNote: "2–3 nights",
    accent: "accent-gold",
    flip: true,
    photo: { src: "/images/fall/fall-coffee-deck.jpg", alt: "Coffee on the lodge deck overlooking the lake" },
    stays: [
      { code: "SE-AUG31", checkIn: "2026-08-31", checkOut: "2026-09-03", label: "Mon, Aug 31 – Thu, Sept 3", nights: 3, rack: 2141, price: 1700 },
      { code: "SE-MW14", checkIn: "2026-09-14", checkOut: "2026-09-16", label: "Mon, Sept 14 – Wed, Sept 16", nights: 2, rack: 1567, price: 1400 },
      { code: "SE-MW21", checkIn: "2026-09-21", checkOut: "2026-09-23", label: "Mon, Sept 21 – Wed, Sept 23", nights: 2, rack: 1550, price: 1375 },
      { code: "SE-MW28", checkIn: "2026-09-28", checkOut: "2026-09-30", label: "Mon, Sept 28 – Wed, Sept 30", nights: 2, rack: 1642, price: 1475 }
    ]
  },
  {
    key: "weekends",
    title: "Long Weekends",
    doorTitle: "A Long Weekend",
    doorNote: "3 nights",
    accent: "accent-taupe",
    flip: false,
    photo: { src: "/images/fall/fall-wine-dock.jpg", alt: "A toast at the lakeside bar table at golden hour" },
    stays: [
      { code: "SE-WE27", checkIn: "2026-08-27", checkOut: "2026-08-30", label: "Thu, Aug 27 – Sun, Aug 30", nights: 3, rack: 2722, price: 2450 },
      { code: "SE-WE17", checkIn: "2026-09-17", checkOut: "2026-09-20", label: "Thu, Sept 17 – Sun, Sept 20", nights: 3, rack: 2930, price: 2325 },
      { code: "SE-WE24", checkIn: "2026-09-24", checkOut: "2026-09-27", label: "Thu, Sept 24 – Sun, Sept 27", nights: 3, rack: 2944, price: 2350 },
      { code: "SE-WE01", checkIn: "2026-10-01", checkOut: "2026-10-04", label: "Thu, Oct 1 – Sun, Oct 4", nights: 3, rack: 3650, price: 2900 }
    ]
  }
];

const FACTS = "Sleeps 16+ · 4 bedrooms · 4 baths · boats, kayaks & lakeside fire pit";

const LEGAL =
  "Rates include all fees, including cleaning. Wisconsin sales tax will be added to your reservation. " +
  "Special rates apply to the exact dates shown, booked direct, while they last. Only open stays are listed.";

const GALLERY = [
  { src: "/images/fall/fall-interior-loft.jpg", alt: "The lodge living room and loft staircase" },
  { src: "/images/fall/fall-reading-nook.jpg", alt: "Reading in bed with a lake view" },
  { src: "/images/fall/fall-dock-chairs.jpg", alt: "Morning on the dock at Nick Lake" },
  { src: "/images/fall/fall-aerial-dusk.jpg", alt: "Nick Lake Lodge and dock at dusk from above" },
  { src: "/images/fall/fall-dock-aerial.jpg", alt: "The dock, boats, and kayaks from above" },
  { src: "/images/fall/fall-hillside-deck.jpg", alt: "Hillside deck and stairs down to the water" },
  { src: "/images/fall/fall-overlook-deck.jpg", alt: "The overlook deck above the lake" },
  { src: "/images/fall/fall-lakefront.jpg", alt: "The lodge from across the lake" },
  { src: "/images/fall/fall-dock-stairs.jpg", alt: "Stairs down to the dock" },
  { src: "/images/fall/fall-kayaks.jpg", alt: "Kayaks at the dock" },
  { src: "/images/fall/fall-lodge-lights.jpg", alt: "The lodge under string lights at dusk" },
  { src: "/images/fall/fall-window-flowers.jpg", alt: "Window light inside the lodge" },
  { src: "/images/fall/fall-firepit-friends.jpg", alt: "Friends around the fire pit at night" },
  { src: "/images/fall/fall-hero-firepit.jpg", alt: "The fire pit glowing at dusk" },
  { src: "/images/fall/fall-lodge-topdown.jpg", alt: "The lodge and fire pit from above at dusk" }
];

function formatDollars(amount) {
  return `$${amount.toLocaleString("en-US")}`;
}

// Today's date in Central time as YYYY-MM-DD. en-CA gives ISO ordering.
function todayCentralYmd() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
}

// Every night of a stay: check-in date through the night before check-out.
function stayNights(checkIn, checkOut) {
  const nights = [];
  const [y, m, d] = checkIn.split("-").map(Number);
  let cursor = new Date(Date.UTC(y, m - 1, d));
  for (;;) {
    const ymd = cursor.toISOString().slice(0, 10);
    if (ymd >= checkOut) break;
    nights.push(ymd);
    cursor = new Date(cursor.getTime() + 86400000);
  }
  return nights;
}

function isOpen(stay, blocked, today) {
  if (stay.checkIn < today) return false;
  return !stayNights(stay.checkIn, stay.checkOut).some((n) => blocked.has(n));
}

function bookingHref(stay) {
  return `/group-details?checkin=${stay.checkIn}&checkout=${stay.checkOut}&promo=${stay.code}`;
}

function StayCard({ stay }) {
  const savings = stay.rack - stay.price;
  // Floor, not round: matches the published per-night figures in the campaign
  // emails ($3,675 / 6 shows as $612, not $613).
  const perNight = Math.floor(stay.price / stay.nights);
  return (
    <div className="sef-card">
      <div className="sef-dates">{stay.label}</div>
      <div className="sef-nights">
        {stay.nights} {stay.nights === 1 ? "night" : "nights"}
      </div>
      <div className="sef-pricing">
        <span className="sef-rack">{formatDollars(stay.rack)}</span>
        <span className="sef-price">{formatDollars(stay.price)}</span>
      </div>
      <div className="sef-pernight">{formatDollars(perNight)} per night</div>
      <span className="sef-save">You save {formatDollars(savings)}</span>
      <a className="sef-cta" href={bookingHref(stay)}>
        Book these dates
      </a>
    </div>
  );
}

function Strip({ onOpen }) {
  return (
    <div className="sef-strip" aria-label="Nick Lake Lodge photos">
      <div className="sef-track">
        {GALLERY.map((photo, i) => (
          <img
            key={photo.src}
            src={photo.src}
            alt={photo.alt}
            loading="lazy"
            onClick={() => onOpen(i)}
          />
        ))}
      </div>
    </div>
  );
}

export default function FallLanding() {
  const [blocked, setBlocked] = useState(null); // null = still loading
  const [lightbox, setLightbox] = useState(null); // null | photo index
  const today = useMemo(() => todayCentralYmd(), []);
  const pageRef = useRef(null);
  const touchX = useRef(null);

  useEffect(() => {
    trackMeta("ViewContent", {
      content_name: "Fall Special Rates",
      content_category: "campaign"
    });
  }, []);

  // Match the hero and chip nav to the site nav's real height.
  useEffect(() => {
    const nav = document.querySelector(".se-nav");
    if (nav && pageRef.current) {
      pageRef.current.style.setProperty("--sef-navh", `${nav.offsetHeight}px`);
    }
  }, []);

  // Live availability. Cards render once this resolves; a 3s cap (and any
  // error) fails open so a slow API never blanks the page.
  useEffect(() => {
    let done = false;
    const finish = (set) => {
      if (!done) {
        done = true;
        setBlocked(set);
      }
    };
    const timer = setTimeout(() => finish(new Set()), 3000);
    const url = `${AVAILABILITY_PATH}?startDate=${SEASON_START}&endDate=${SEASON_END}`;
    fetch(url)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        clearTimeout(timer);
        finish(new Set(data?.ok ? data.result?.blockedDates || [] : []));
      })
      .catch(() => {
        clearTimeout(timer);
        finish(new Set());
      });
    return () => {
      done = true;
      clearTimeout(timer);
    };
  }, []);

  const groups = useMemo(() => {
    if (blocked === null) return [];
    return GROUPS.map((group) => ({
      ...group,
      stays: group.stays.filter((stay) => isOpen(stay, blocked, today))
    })).filter((group) => group.stays.length > 0);
  }, [blocked, today]);

  const ready = blocked !== null;
  const wrapped = ready && groups.length === 0;

  // Scroll reveals + active chip tracking, re-run when the visible groups change.
  useEffect(() => {
    if (!ready) return undefined;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const revealables = document.querySelectorAll(".sef-card, .sef-pane");
    if (reduce || !("IntersectionObserver" in window)) {
      revealables.forEach((el) => el.classList.add("seen"));
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("seen");
            io.unobserve(e.target);
          }
        });
      },
      { threshold: 0.15 }
    );
    revealables.forEach((el) => io.observe(el));

    const chips = document.querySelectorAll(".sef-staynav a");
    const nav = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            chips.forEach((ch) =>
              ch.classList.toggle("active", ch.getAttribute("href") === `#${e.target.id}`)
            );
          }
        });
      },
      { rootMargin: "-40% 0px -50% 0px" }
    );
    document.querySelectorAll(".sef-chapter").forEach((s) => nav.observe(s));
    return () => {
      io.disconnect();
      nav.disconnect();
    };
  }, [ready, groups]);

  // Gentle scroll parallax on the section photos.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    let ticking = false;
    const run = () => {
      const vh = window.innerHeight;
      document.querySelectorAll(".sef-pane").forEach((pane) => {
        const frame = pane.querySelector(".sef-frame");
        if (!frame) return;
        const r = pane.getBoundingClientRect();
        const mid = r.top + r.height / 2 - vh / 2;
        frame.style.translate = `0 ${(-mid * 0.06).toFixed(1)}px`;
      });
      ticking = false;
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(run);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    run();
    return () => window.removeEventListener("scroll", onScroll);
  }, [ready, groups]);

  // Lightbox: keyboard, scroll lock.
  const showPhoto = useCallback((i) => {
    setLightbox(((i % GALLERY.length) + GALLERY.length) % GALLERY.length);
  }, []);

  useEffect(() => {
    if (lightbox === null) {
      document.body.style.overflow = "";
      return undefined;
    }
    document.body.style.overflow = "hidden";
    const onKey = (e) => {
      if (e.key === "Escape") setLightbox(null);
      if (e.key === "ArrowLeft") showPhoto(lightbox - 1);
      if (e.key === "ArrowRight") showPhoto(lightbox + 1);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [lightbox, showPhoto]);

  return (
    <div className="sef-page" ref={pageRef}>
      {/* Hero */}
      <section className="sef-hero">
        <div className="sef-hero-media">
          <div className="sef-hero-layer" role="img" aria-label="Aerial view of Nick Lake Lodge on secluded Nick Lake" />
          <div className="sef-scrim" />
        </div>
        <div className="sef-hero-content">
          <p className="sef-eyebrow">Schliesmann Estates &middot; Birchwood, Wisconsin</p>
          <h1>Fall Colors at the Lake</h1>
          <p className="sef-sub">
            Our <em>Fall Colors</em> discounted rates are now live.
          </p>
          {!wrapped && (
            <>
              <p className="sef-ask">What kind of getaway are you after?</p>
              <nav className="sef-doors">
                {(ready ? groups : GROUPS).map((group) => (
                  <a className="sef-door" key={group.key} href={`#${group.key}`}>
                    <span className="sef-door-title">{group.doorTitle}</span>
                    <span className="sef-door-note">{group.doorNote}</span>
                  </a>
                ))}
              </nav>
            </>
          )}
          <p className="sef-hint">Calendar closes October 4th</p>
        </div>
      </section>

      {/* Sticky chip nav */}
      {!wrapped && (
        <nav className="sef-staynav" aria-label="Stay types">
          {(ready ? groups : GROUPS).map((group) => (
            <a key={group.key} href={`#${group.key}`}>
              {group.key === "weeks" ? "Weeks" : group.key === "midweeks" ? "Midweeks" : "Weekends"}
            </a>
          ))}
        </nav>
      )}

      {/* Stay sections */}
      {groups.map((group) => (
        <section className={`sef-chapter ${group.accent}${group.flip ? " flip" : ""}`} id={group.key} key={group.key}>
          <div className="sef-chapter-head">
            <h2>{group.title}</h2>
            <p className="sef-facts">{FACTS}</p>
          </div>
          <div className="sef-chapter-inner">
            <div className="sef-pane">
              <div className="sef-frame-wrap">
                <div className="sef-frame">
                  <img src={group.photo.src} alt={group.photo.alt} />
                </div>
              </div>
            </div>
            <div className="sef-copy">
              <div className="sef-cards">
                {group.stays.map((stay) => (
                  <StayCard key={stay.code} stay={stay} />
                ))}
              </div>
            </div>
          </div>
          <Strip onOpen={showPhoto} />
          <p className="sef-legal">{LEGAL}</p>
        </section>
      ))}

      {/* Everything booked */}
      {wrapped && (
        <div className="sef-wrapped">
          <p>
            That&rsquo;s a wrap on fall 2026. Every remaining stay has been booked, but
            Winter 2026/27 and Summer 2027 are open now.
          </p>
          <a className="sef-cta" href="/select-season">
            Book Your Stay
          </a>
        </div>
      )}

      {/* Lightbox */}
      {lightbox !== null && (
        <div
          className="sef-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Photo viewer"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightbox(null);
          }}
          onTouchStart={(e) => {
            touchX.current = e.changedTouches[0].clientX;
          }}
          onTouchEnd={(e) => {
            if (touchX.current === null) return;
            const dx = e.changedTouches[0].clientX - touchX.current;
            if (dx > 45) showPhoto(lightbox - 1);
            else if (dx < -45) showPhoto(lightbox + 1);
            touchX.current = null;
          }}
        >
          <img src={GALLERY[lightbox].src} alt={GALLERY[lightbox].alt} />
          <button className="sef-lb-btn sef-lb-close" aria-label="Close" onClick={() => setLightbox(null)}>
            &times;
          </button>
          <button className="sef-lb-btn sef-lb-prev" aria-label="Previous photo" onClick={() => showPhoto(lightbox - 1)}>
            &#8249;
          </button>
          <button className="sef-lb-btn sef-lb-next" aria-label="Next photo" onClick={() => showPhoto(lightbox + 1)}>
            &#8250;
          </button>
          <span className="sef-lb-count">
            {lightbox + 1} / {GALLERY.length}
          </span>
        </div>
      )}
    </div>
  );
}
