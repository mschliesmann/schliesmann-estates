"use client";

import { useEffect, useRef, useState } from "react";
import { trackMeta } from "./MetaPixel";
import "./giveaway.css";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Entries close Wednesday, August 19, 2026 at 11:59 PM Central (CDT = UTC-5).
// The server enforces the same cutoff; this just switches the UI.
const ENTRIES_CLOSE_MS = Date.UTC(2026, 7, 20, 5, 0, 0);

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";

const HERO_IMAGE = "/images/lake-and-outdoors/dji-20250828172609-0069-d.jpg";

// Prize-window availability. Reads the same public Hostaway-backed endpoint the
// booking flow uses, so the popup never goes stale as nights get booked.
// Same-origin via the /api/booking rewrite in next.config.mjs (never Cloud Run
// directly), so CORS never applies and this works on Netlify deploy previews,
// whose origins aren't in the booking API's allowlist.
const AVAILABILITY_PATH = "/api/booking/public/availability";
const PRIZE_NIGHTS = 3;
const CHECK_IN_WEEKDAYS = new Set([1, 2, 3]); // Monday, Tuesday, Wednesday
const WINDOW_START = "2026-08-25";
// Season now runs through an October 11 check-out, so the last night anyone can
// stay is October 10. A 3-night prize stay therefore has to start by October 7
// (nights 7/8/9, out the 10th); a winner adding the weekend can run to the 11th.
const LAST_CHECK_IN = "2026-10-07";
const LAST_NIGHT = "2026-10-10";
const CALENDAR_END = "2026-10-11"; // season close / last possible check-out
const AVAIL_MONTHS = [
  { label: "August 2026", year: 2026, month: 7 },
  { label: "September 2026", year: 2026, month: 8 },
  { label: "October 2026", year: 2026, month: 9 }
];
const WEEKDAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

const IG_HANDLE_RE = /^[a-z0-9._]{1,30}$/;

// Accepts "@name", "name", or a pasted profile URL. Returns "" when invalid.
// Mirrors the same function on the server so the two never disagree.
function normalizeIgHandle(raw) {
  let value = String(raw || "").trim();
  const fromUrl = value.match(/instagram\.com\/([^/?#\s]+)/i);
  if (fromUrl) value = fromUrl[1];
  value = value.replace(/^@+/, "").trim().toLowerCase();
  if (!IG_HANDLE_RE.test(value)) return "";
  return `@${value}`;
}

// Date helpers work in UTC so the grid never shifts by a day for a visitor in
// another timezone.
function toYmd(date) {
  return date.toISOString().slice(0, 10);
}

function fromYmd(value) {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function addDays(date, days) {
  return new Date(date.getTime() + days * 86400000);
}

// A date works as a prize check-in when it falls on Mon/Tue/Wed inside the
// window and all three nights of the stay are open.
function isOpenCheckIn(ymd, blocked, closedOnArrival) {
  if (ymd < WINDOW_START || ymd > LAST_CHECK_IN) return false;
  const date = fromYmd(ymd);
  if (!CHECK_IN_WEEKDAYS.has(date.getUTCDay())) return false;
  if (closedOnArrival.has(ymd)) return false;
  for (let i = 0; i < PRIZE_NIGHTS; i += 1) {
    if (blocked.has(toYmd(addDays(date, i)))) return false;
  }
  return true;
}

// Three states, not two. The old calendar only distinguished "check-in day" from
// everything else, which made every Thursday through Sunday look booked when the
// lodge was wide open — and hid the fact that a winner can extend into a weekend.
//   checkin : Mon/Tue/Wed with all 3 nights free — where a stay can start
//   free    : night is open, just not a day a stay can start on
//   booked  : night is already taken
function buildMonthCells(year, month, checkInDates, blocked) {
  const first = new Date(Date.UTC(year, month, 1));
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells = [];
  for (let i = 0; i < first.getUTCDay(); i += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    const ymd = toYmd(new Date(Date.UTC(year, month, day)));
    const inWindow = ymd >= WINDOW_START && ymd <= LAST_NIGHT;
    let state = "out";
    if (inWindow) {
      if (blocked.has(ymd)) state = "booked";
      else if (checkInDates.has(ymd)) state = "checkin";
      else state = "free";
    }
    cells.push({ day, ymd, state });
  }
  return cells;
}

const CELL_LABEL = {
  checkin: "Available check-in day",
  free: "Open, but a stay can't start here",
  booked: "Already booked",
  out: "Outside the prize window"
};

function AvailabilityModal({ onClose }) {
  const [state, setState] = useState({
    status: "loading",
    checkInDates: new Set(),
    blocked: new Set()
  });
  const closeRef = useRef(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const url = new URL(AVAILABILITY_PATH, window.location.origin);
        url.searchParams.set("startDate", WINDOW_START);
        url.searchParams.set("endDate", CALENDAR_END);
        const resp = await fetch(url.toString(), { method: "GET" });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data?.result) throw new Error("unavailable");

        const blocked = new Set(data.result.blockedDates || []);
        const closedOnArrival = new Set(data.result.closedOnArrivalDates || []);
        const checkInDates = new Set();
        let cursor = fromYmd(WINDOW_START);
        const end = fromYmd(LAST_CHECK_IN);
        while (cursor <= end) {
          const ymd = toYmd(cursor);
          if (isOpenCheckIn(ymd, blocked, closedOnArrival)) checkInDates.add(ymd);
          cursor = addDays(cursor, 1);
        }
        if (active) setState({ status: "ready", checkInDates, blocked });
      } catch {
        if (active)
          setState({ status: "error", checkInDates: new Set(), blocked: new Set() });
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Trap the page behind the dialog and wire up Escape to close.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(e) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  const hasOpenDates = state.checkInDates.size > 0;

  return (
    <div
      className="se-giveaway__modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="se-giveaway__modal"
        role="dialog"
        aria-modal="true"
        aria-label="Open dates for the prize stay"
      >
        <div className="se-giveaway__modal-head">
          <h3>Open dates</h3>
          <button
            type="button"
            className="se-giveaway__modal-close"
            onClick={onClose}
            ref={closeRef}
            aria-label="Close"
          >
            &times;
          </button>
        </div>

        <p className="se-giveaway__modal-sub">
          Your 3 nights start on a Monday, Tuesday, or Wednesday, and those are the
          highlighted days. Anything not crossed out is open, so there's room to add
          the weekend onto your stay.
        </p>

        {state.status === "loading" ? (
          <p className="se-giveaway__modal-note">Checking the calendar…</p>
        ) : state.status === "error" ? (
          <p className="se-giveaway__modal-note">
            We couldn't load the live calendar right now. Message us on{" "}
            <a
              href="https://www.instagram.com/schliesmannestates/"
              target="_blank"
              rel="noopener noreferrer"
            >
              @schliesmannestates
            </a>{" "}
            and we'll confirm what's open.
          </p>
        ) : (
          <>
            <div className="se-giveaway__months">
              {AVAIL_MONTHS.map((m) => (
                <div className="se-giveaway__month" key={m.label}>
                  <p className="se-giveaway__month-name">{m.label}</p>
                  <div className="se-giveaway__weekdays" aria-hidden="true">
                    {WEEKDAY_LABELS.map((d, i) => (
                      <span key={i}>{d}</span>
                    ))}
                  </div>
                  <div className="se-giveaway__days">
                    {buildMonthCells(
                      m.year,
                      m.month,
                      state.checkInDates,
                      state.blocked
                    ).map((cell, i) =>
                      cell === null ? (
                        <span className="se-giveaway__day is-empty" key={`e${i}`} />
                      ) : (
                        <span
                          key={cell.ymd}
                          className={`se-giveaway__day is-${cell.state}`}
                          title={CELL_LABEL[cell.state]}
                        >
                          {cell.day}
                        </span>
                      )
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="se-giveaway__legend">
              <span>
                <i className="se-giveaway__swatch is-checkin" /> Start your stay here
              </span>
              <span>
                <i className="se-giveaway__swatch is-free" /> Open to stay
              </span>
              <span>
                <i className="se-giveaway__swatch is-booked" /> Booked
              </span>
            </div>

            <p className="se-giveaway__modal-note">
              Want to make it a long weekend? Check in on a Wednesday and you can ask
              to stay through Sunday. Extra nights are worked out with the winner
              after the draw.
            </p>

            <p className="se-giveaway__modal-note">
              {hasOpenDates
                ? "This is our live calendar, so open nights can be booked by other guests before the draw. The winner picks from whatever is still open."
                : "Every night in the window is booked at the moment. Dates open up as plans change, so check back before the draw."}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

const STEPS = [
  {
    title: "Follow all three accounts",
    body: (
      <>
        Follow{" "}
        <a href="https://www.instagram.com/obieandsteph/" target="_blank" rel="noopener noreferrer">
          @obieandsteph
        </a>
        ,{" "}
        <a href="https://www.instagram.com/ovjphotography/" target="_blank" rel="noopener noreferrer">
          @ovjphotography
        </a>
        , and{" "}
        <a href="https://www.instagram.com/schliesmannestates/" target="_blank" rel="noopener noreferrer">
          @schliesmannestates
        </a>{" "}
        on Instagram.
      </>
    )
  },
  {
    title: "Like the giveaway post",
    body: <>Give the giveaway post a like so we can confirm your entry.</>
  },
  {
    title: "Tag 2 friends",
    body: <>Tag 2 friends you'd bring with you in the comments on the giveaway post.</>
  },
  {
    title: "Complete this form",
    body: <>Fill out the entry form below. That's your official entry.</>
  }
];

export default function GiveawayLanding() {
  const [form, setForm] = useState({
    name: "",
    email: "",
    igHandle: "",
    phone: "",
    storyShare: false,
    waitlist2027: false,
    company: "" // honeypot
  });
  const [status, setStatus] = useState("idle"); // idle | submitting | success | error
  const [error, setError] = useState("");
  const [utmSource, setUtmSource] = useState("");
  const [closed, setClosed] = useState(false);
  const [availOpen, setAvailOpen] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const turnstileRef = useRef(null);
  const turnstileWidgetId = useRef(null);

  // Capture UTM parameters from the link in bio.
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const parts = ["utm_source", "utm_medium", "utm_campaign"]
        .map((k) => params.get(k))
        .filter(Boolean);
      if (parts.length) setUtmSource(parts.join(" / "));
    } catch {}
    if (Date.now() > ENTRIES_CLOSE_MS) setClosed(true);
  }, []);

  // Cloudflare Turnstile: load the script once, then render explicitly so it
  // works with client-side mounting. Skips cleanly if no site key is set yet.
  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || closed) return;

    function renderWidget() {
      if (!window.turnstile || !turnstileRef.current || turnstileWidgetId.current !== null) return;
      turnstileWidgetId.current = window.turnstile.render(turnstileRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        callback: (token) => setTurnstileToken(token),
        "expired-callback": () => setTurnstileToken(""),
        "error-callback": () => setTurnstileToken("")
      });
    }

    if (window.turnstile) {
      renderWidget();
      return;
    }
    window.__seTurnstileOnLoad = renderWidget;
    if (!document.querySelector('script[src*="challenges.cloudflare.com/turnstile"]')) {
      const s = document.createElement("script");
      s.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?onload=__seTurnstileOnLoad";
      s.async = true;
      s.defer = true;
      document.head.appendChild(s);
    }
  }, [closed]);

  function update(e) {
    const { name, value, type, checked } = e.target;
    setForm((f) => ({ ...f, [name]: type === "checkbox" ? checked : value }));
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError("");

    if (!form.name.trim()) {
      setError("Please enter your name.");
      return;
    }
    if (!EMAIL_RE.test(form.email.trim())) {
      setError("Please enter a valid email.");
      return;
    }
    const igHandle = normalizeIgHandle(form.igHandle);
    if (!igHandle) {
      setError("Please enter your Instagram handle so we can verify your entry.");
      return;
    }
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setError("Please complete the verification above the button.");
      return;
    }

    setStatus("submitting");
    try {
      const resp = await fetch("/api/giveaway", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          igHandle,
          phone: form.phone.trim(),
          storyShare: !!form.storyShare,
          waitlist2027: !!form.waitlist2027,
          company: form.company,
          utmSource,
          turnstileToken
        })
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.status === 410) {
        setClosed(true);
        setStatus("idle");
        return;
      }
      if (!resp.ok || !data.ok) throw new Error(data.error || "Something went wrong.");
      trackMeta("Lead", { content_name: "Fall Colors Giveaway" });
      setStatus("success");
    } catch (err) {
      setStatus("error");
      setError(err.message || "Something went wrong. Please try again.");
      if (TURNSTILE_SITE_KEY && window.turnstile && turnstileWidgetId.current !== null) {
        window.turnstile.reset(turnstileWidgetId.current);
        setTurnstileToken("");
      }
    }
  }

  return (
    <div className="se-giveaway">
      {/* Hero */}
      <div className="se-giveaway__hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={HERO_IMAGE} alt="Nick Lake Lodge above the lake in Birchwood, Wisconsin" />
        <div className="se-giveaway__hero-overlay">
          <p className="se-giveaway__eyebrow">Schliesmann Estates</p>
          <h1 className="se-giveaway__title">Fall Colors Giveaway</h1>
          <p className="se-giveaway__hero-sub">
            Win a free 3-night stay at Nick Lake Lodge for up to 12 guests
          </p>
        </div>
      </div>

      <div className="se-giveaway__inner">
        {/* Prize */}
        <section className="se-giveaway__section se-giveaway__section--center">
          <h2>The Prize</h2>
          <p className="se-giveaway__prize-lead">
            <strong>
              Win a free 3-night stay at Nick Lake Lodge in Birchwood, Wisconsin. Up to
              12 guests. Your stay includes:
            </strong>
          </p>
          <ul className="se-giveaway__list">
            <li>
              Complimentary pre-arrival grocery stocking
              <ul className="se-giveaway__sublist">
                <li>
                  Order online from the local grocery store. We'll handle pickup,
                  delivery, and staging.
                </li>
              </ul>
            </li>
            <li>Complimentary early check-in (10 AM CST)</li>
            <li>Up to 2 pets stay free</li>
          </ul>
          <div className="se-giveaway__winner-box">
            <p className="se-giveaway__draw">
              <strong>A winner will be selected on Thursday, August 20th, 2026 at 2 PM CST.</strong>
            </p>
            <ul className="se-giveaway__winner-list">
              <li>
                Winner selects any open dates between August 25th and October 11th.{" "}
                <button
                  type="button"
                  className="se-giveaway__avail-link"
                  onClick={() => setAvailOpen(true)}
                >
                  See open dates
                </button>
              </li>
              <li>Your 3 nights start on a Monday, Tuesday, or Wednesday</li>
            </ul>
            <p className="se-giveaway__weekend-note">
              Want to stay longer? The winner has the option to add the weekend. Terms
              discussed after the winner is selected.
            </p>
          </div>
          <p className="se-giveaway__urgency">
            This is the last chance to stay at Nick Lake Lodge in 2026!
          </p>
        </section>

        {/* Steps */}
        <section className="se-giveaway__section">
          <h2>How to Enter</h2>
          <ol className="se-giveaway__steps">
            {STEPS.map((step, i) => (
              <li key={i}>
                <span className="se-giveaway__step-num">{i + 1}</span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="se-giveaway__bonus">
            <span className="se-giveaway__bonus-badge">+5</span>
            <div>
              <strong>5 bonus entries</strong>
              <p>
                Share the giveaway post to your Instagram story and tag{" "}
                <a href="https://www.instagram.com/obieandsteph/" target="_blank" rel="noopener noreferrer">
                  @obieandsteph
                </a>
                ,{" "}
                <a href="https://www.instagram.com/ovjphotography/" target="_blank" rel="noopener noreferrer">
                  @ovjphotography
                </a>
                , and{" "}
                <a href="https://www.instagram.com/schliesmannestates/" target="_blank" rel="noopener noreferrer">
                  @schliesmannestates
                </a>
                .
              </p>
            </div>
          </div>
        </section>

        {/* Form / confirmation / closed */}
        <section className="se-giveaway__section" id="enter">
          {closed ? (
            <div className="se-giveaway__success">
              <h2>Entries are closed</h2>
              <p>
                The Fall Colors Giveaway closed on August 19 and our winner has been
                drawn and notified. Thanks to everyone who entered.
              </p>
              <p>
                Fall on the lake is the best week of the year up here, and a few nights
                are still open before the season ends October 11.
              </p>
              <a
                className="se-giveaway__book"
                href={"/group-details?utm_source=giveaway&utm_medium=closed"}
              >
                See Open Fall Dates
              </a>
            </div>
          ) : status === "success" ? (
            <div className="se-giveaway__success">
              <h2>Good luck!</h2>
              <p>
                Your entry is in. Make sure you're following{" "}
                <a href="https://www.instagram.com/obieandsteph/" target="_blank" rel="noopener noreferrer">
                  @obieandsteph
                </a>
                ,{" "}
                <a href="https://www.instagram.com/ovjphotography/" target="_blank" rel="noopener noreferrer">
                  @ovjphotography
                </a>
                , and{" "}
                <a href="https://www.instagram.com/schliesmannestates/" target="_blank" rel="noopener noreferrer">
                  @schliesmannestates
                </a>{" "}
                and that you liked the giveaway post and tagged 2 friends on it. We verify
                before awarding the prize.
              </p>
              <div className="se-giveaway__bonus">
                <span className="se-giveaway__bonus-badge">+5</span>
                <div>
                  <strong>Want 5 bonus entries?</strong>
                  <p>
                    Share the giveaway post to your Instagram story and tag{" "}
                    <a href="https://www.instagram.com/obieandsteph/" target="_blank" rel="noopener noreferrer">
                      @obieandsteph
                    </a>
                    ,{" "}
                    <a href="https://www.instagram.com/ovjphotography/" target="_blank" rel="noopener noreferrer">
                      @ovjphotography
                    </a>
                    , and{" "}
                    <a href="https://www.instagram.com/schliesmannestates/" target="_blank" rel="noopener noreferrer">
                      @schliesmannestates
                    </a>
                    . Tagging us sends it straight to our inbox, so we'll see it and
                    credit your entries.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <>
              <h2>Enter the Giveaway</h2>
              <form className="se-giveaway__form" onSubmit={onSubmit} noValidate>
                <label>
                  Name*
                  <input name="name" value={form.name} onChange={update} required autoComplete="name" />
                </label>
                <label>
                  Email*
                  <input
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={update}
                    required
                    autoComplete="email"
                  />
                </label>
                <label>
                  Instagram handle*
                  <input
                    name="igHandle"
                    value={form.igHandle}
                    onChange={update}
                    required
                    placeholder="@yourhandle"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck="false"
                  />
                  <span className="se-giveaway__hint">
                    We use this to confirm the follow, the tag, and your bonus entries.
                  </span>
                </label>
                <label>
                  Phone
                  <input
                    name="phone"
                    type="tel"
                    value={form.phone}
                    onChange={update}
                    autoComplete="tel"
                  />
                </label>
                <label className="se-giveaway__check">
                  <input
                    type="checkbox"
                    name="storyShare"
                    checked={form.storyShare}
                    onChange={update}
                  />
                  <span>
                    I shared the giveaway post to my Instagram story and tagged all
                    three accounts. <strong>(+5 entries)</strong>
                  </span>
                </label>
                <label className="se-giveaway__check">
                  <input
                    type="checkbox"
                    name="waitlist2027"
                    checked={form.waitlist2027}
                    onChange={update}
                  />
                  <span>
                    Join our 2027 waitlist and be the first to know when we open the
                    calendar.
                  </span>
                </label>
                <input
                  className="se-giveaway__hp"
                  type="text"
                  name="company"
                  value={form.company}
                  onChange={update}
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                />

                {TURNSTILE_SITE_KEY ? (
                  <div className="se-giveaway__turnstile" ref={turnstileRef} />
                ) : null}

                {error ? <p className="se-giveaway__error">{error}</p> : null}

                <p className="se-giveaway__consent">
                  By entering, you're signing up for the Schliesmann Estates newsletter.
                  Unsubscribe anytime.
                </p>

                <button
                  className="se-giveaway__submit"
                  type="submit"
                  disabled={status === "submitting"}
                >
                  {status === "submitting" ? "Entering…" : "Enter the Giveaway"}
                </button>
              </form>
            </>
          )}
        </section>

        {/* Secondary CTA */}
        <section className="se-giveaway__section se-giveaway__cta">
          <p>{closed ? "Still want the lake this fall?" : "Can't wait?"}</p>
          <a href="/select-season?utm_source=giveaway" className="se-giveaway__cta-link">
            Book one of the last open nights of the season
          </a>
        </section>

        {/* Fine print */}
        <footer className="se-giveaway__fine">
          <p>
            No purchase necessary. Open to legal US residents 25 and older. Entries
            closed August 19, 2026 at 11:59 PM Central.{" "}
            <a href="/giveaway/rules">Official Rules</a>
          </p>
          <p>
            This promotion is in no way sponsored, endorsed or administered by, or
            associated with, Instagram.
          </p>
        </footer>
      </div>

      {availOpen ? <AvailabilityModal onClose={() => setAvailOpen(false)} /> : null}
    </div>
  );
}
