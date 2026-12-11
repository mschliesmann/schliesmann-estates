"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import TripChecklist from "./TripChecklist";

/**
 * Finalize hub: the single page guests land on from the booking emails to
 * complete both finalize steps (Authenticate ID check + rental agreement in
 * the guest portal). Both flows are vendor-hosted, so each step opens in a
 * new tab and this page keeps polling the booking API for Hostaway's
 * authoritative completion flags — the guest's clicks never decide a step's
 * done state, only the flags do. When both flags are true the API also
 * releases the arrival instructions email, and this page shows "all set."
 *
 * Below the two steps sits the trip checklist (TripChecklist): dinner
 * proteins, the grocery order, the itinerary and the agreement links. It
 * stays on the page after the two steps are done, because those are due
 * closer to the stay.
 */

const POLL_INTERVAL_MS = 8000;

function getApiBase() {
  if (typeof window === "undefined") return "";
  return (
    process.env.NEXT_PUBLIC_BOOKING_API_BASE ||
    `${window.location.origin}/api/booking`
  );
}

function readVisited(bookingRef) {
  try {
    const raw = window.sessionStorage.getItem(`se-finalize-visited-${bookingRef}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeVisited(bookingRef, visited) {
  try {
    window.sessionStorage.setItem(
      `se-finalize-visited-${bookingRef}`,
      JSON.stringify(visited)
    );
  } catch {
    /* storage unavailable is fine; steps just show as not started */
  }
}

// Vendor flows (Authenticate ID check, Hostaway check-in form) hand the guest
// back to a bare /finalize with no query string, so the hub keeps its own copy
// of the link params and recovers them on arrival. Only ever written after the
// booking API has validated the pair, so a stale or mistyped link can never
// overwrite a good session. Short-lived on purpose: it only has to survive one
// sitting, and a guest returning days later comes back through their email.
const SESSION_STORAGE_KEY = "se-finalize-session";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function saveSession(ref, token) {
  try {
    window.localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ ref, token, savedAt: Date.now() })
    );
  } catch {
    /* storage unavailable is fine; recovery just won't be offered */
  }
}

function loadSession() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(SESSION_STORAGE_KEY) || "null");
    const ref = String(parsed?.ref || "").trim();
    const token = String(parsed?.token || "").trim();
    const savedAt = Number(parsed?.savedAt || 0);
    if (!ref || !token) return null;
    if (!Number.isFinite(savedAt) || Date.now() - savedAt > SESSION_TTL_MS) {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    return { ref, token };
  } catch {
    return null;
  }
}

function StepCard({ stepNumber, title, description, cta, href, done, confirming, onOpen, newTab }) {
  return (
    <div className={`se-finalize__step${done ? " is-done" : ""}`}>
      <div className="se-finalize__step-badge" aria-hidden="true">
        {done ? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        ) : (
          <span>{stepNumber}</span>
        )}
      </div>
      <h2 className="se-finalize__step-title">{title}</h2>
      {done ? (
        <p className="se-finalize__step-status is-done">Done</p>
      ) : confirming ? (
        <p className="se-finalize__step-status is-confirming">
          <span className="se-finalize__spinner" aria-hidden="true" />
          Confirming with our system&hellip; this may take a moment.
        </p>
      ) : (
        <p className="se-finalize__step-desc">{description}</p>
      )}
      {!done && (
        <a
          className="se-finalize__btn"
          href={href}
          {...(newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          onClick={onOpen}
        >
          {confirming ? "Reopen" : cta}
        </a>
      )}
    </div>
  );
}

export default function FinalizeHub() {
  const [phase, setPhase] = useState("loading"); // loading | returned | invalid | error | ready | allset
  const [data, setData] = useState(null);
  const [visited, setVisited] = useState({});
  // Desktop opens each vendor flow in a new tab so the hub stays visible.
  // Touch devices navigate in the same tab instead — new tabs get lost on
  // mobile, and the back gesture is the natural way home; the hub re-checks
  // status the moment it's shown again (pageshow handles bfcache restores).
  const [newTab, setNewTab] = useState(true);
  const paramsRef = useRef({ ref: "", token: "" });
  const pollTimerRef = useRef(null);

  const fetchStatus = useCallback(async () => {
    const { ref, token } = paramsRef.current;
    if (!ref || !token) return;
    try {
      const resp = await fetch(
        `${getApiBase()}/public/finalize?ref=${encodeURIComponent(ref)}&token=${encodeURIComponent(token)}`,
        { cache: "no-store" }
      );
      if (resp.status === 404 || resp.status === 400) {
        setPhase("invalid");
        return;
      }
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload.ok) throw new Error(payload.error || `HTTP ${resp.status}`);
      setData(payload);
      saveSession(ref, token);
      setPhase(payload.status?.complete ? "allset" : "ready");
    } catch {
      // Keep the last good screen if we have one; only show the error state
      // when we've never loaded successfully.
      setPhase((current) => (current === "loading" ? "error" : current));
    }
  }, []);

  // Read the link params once on mount, then start polling.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    let ref = String(params.get("ref") || "").trim();
    let token = String(params.get("token") || "").trim();
    // Arrived from a vendor redirect with a bare URL. Fall back to the saved
    // session and put the params back in the address bar so a refresh, a
    // bookmark, or a back gesture still resolves to the same reservation.
    if (!ref || !token) {
      const recovered = loadSession();
      if (recovered) {
        ref = recovered.ref;
        token = recovered.token;
        const restored = new URLSearchParams({ ref, token });
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}?${restored.toString()}`
        );
      }
    }
    if (!ref || !token) {
      // A URL carrying neither param is almost always a guest coming back from
      // a vendor step, not a broken link. Channel bookings (Airbnb) never open
      // the hub at all, so they have no session to recover and would otherwise
      // land on the "we couldn't find that reservation" screen right after
      // handing over their ID. A half-filled URL really is a bad link.
      setPhase(params.has("ref") || params.has("token") ? "invalid" : "returned");
      return undefined;
    }
    paramsRef.current = { ref, token };
    setVisited(readVisited(ref));
    setNewTab(window.matchMedia("(hover: hover) and (pointer: fine)").matches);
    fetchStatus();

    const onFocus = () => fetchStatus();
    const onVisibility = () => {
      if (document.visibilityState === "visible") fetchStatus();
    };
    const onPageShow = () => fetchStatus();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [fetchStatus]);

  // Poll while the tab is visible. Keep polling briefly after completion so
  // the "email sent" note can flip from "on the way" to "sent."
  useEffect(() => {
    if (phase !== "ready" && !(phase === "allset" && data && !data.arrivalEmailSent)) {
      return undefined;
    }
    pollTimerRef.current = window.setInterval(() => {
      if (document.visibilityState === "visible") fetchStatus();
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(pollTimerRef.current);
  }, [phase, data, fetchStatus]);

  // After an Add to My Stay purchase the API returns the refreshed checklist
  // and add-on list; fold it in without waiting for the next poll.
  const mergeTripData = (patch) => {
    const { ok, purchase, ...rest } = patch || {};
    setData((current) => (current ? { ...current, ...rest } : current));
  };

  const markVisited = (key) => {
    const next = { ...visited, [key]: true };
    setVisited(next);
    writeVisited(paramsRef.current.ref, next);
  };

  if (phase === "loading") {
    return (
      <section className="se-finalize" aria-busy="true">
        <div className="se-finalize__card">
          <p className="se-finalize__eyebrow">Finalize Your Reservation</p>
          <p className="se-finalize__loading">
            <span className="se-finalize__spinner" aria-hidden="true" />
            Loading your reservation&hellip;
          </p>
        </div>
      </section>
    );
  }

  if (phase === "returned") {
    return (
      <section className="se-finalize">
        <div className="se-finalize__card">
          <p className="se-finalize__eyebrow">Schliesmann Estates</p>
          <h1 className="se-finalize__title">You&rsquo;re all set here.</h1>
          <p className="se-finalize__body">
            If you just finished a verification or check-in step, there&rsquo;s
            nothing more to do on this page. Your progress is recorded
            automatically.
          </p>
          <p className="se-finalize__body">
            Booked directly with us? Open the trip checklist link in your
            confirmation email to pick up where you left off.
          </p>
          <div className="se-finalize__allset-actions">
            <a className="se-finalize__btn" href="/">
              Visit Our Website
            </a>
          </div>
          <p className="se-finalize__hint">
            Questions? Text us at <a href="tel:+17156002447">715-600-2447</a>.
          </p>
        </div>
      </section>
    );
  }

  if (phase === "invalid") {
    return (
      <section className="se-finalize">
        <div className="se-finalize__card">
          <p className="se-finalize__eyebrow">Finalize Your Reservation</p>
          <h1 className="se-finalize__title">We couldn&rsquo;t find that reservation</h1>
          <p className="se-finalize__body">
            This link doesn&rsquo;t match an active booking. Please open the most
            recent email from us and use the button in it, or text us at <a href="tel:+17156002447">715-600-2447</a> and
            we&rsquo;ll get you squared away.
          </p>
        </div>
      </section>
    );
  }

  if (phase === "error") {
    return (
      <section className="se-finalize">
        <div className="se-finalize__card">
          <p className="se-finalize__eyebrow">Finalize Your Reservation</p>
          <h1 className="se-finalize__title">Something hiccuped</h1>
          <p className="se-finalize__body">
            We couldn&rsquo;t load your reservation status. Give it a moment and
            try again.
          </p>
          <button
            type="button"
            className="se-finalize__btn"
            onClick={() => {
              setPhase("loading");
              fetchStatus();
            }}
          >
            Try Again
          </button>
        </div>
      </section>
    );
  }

  const firstName = String(data?.guestFirstName || "").trim();

  const tripOpen = Boolean(
    (data?.checklist?.chef && !data.checklist.chef.done) ||
      (data?.checklist?.grocery && !data.checklist.grocery.done)
  );

  if (phase === "allset") {
    return (
      <section className="se-finalize">
        <div className="se-finalize__card is-allset">
          <div className="se-finalize__allset-badge" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <p className="se-finalize__eyebrow">Reservation Finalized</p>
          <h1 className="se-finalize__title">
            You&rsquo;re all set{firstName ? `, ${firstName}` : ""}.
          </h1>
          <p className="se-finalize__body">
            Your ID is verified and your rental agreement is signed.{" "}
            {data?.arrivalEmailSent
              ? "Your arrival instructions just landed in your inbox, with guest portal access for your address, Wi-Fi, and door code."
              : "Your arrival instructions are on the way to your inbox, with guest portal access for your address, Wi-Fi, and door code."}
          </p>
          <TripChecklist
            data={data}
            apiBase={getApiBase()}
            auth={paramsRef.current}
            firstStepNumber={1}
            newTab={newTab}
            onChanged={mergeTripData}
          />
          <p className="se-finalize__hint">
            {tripOpen
              ? "This page saves as you go. Come back any time from your confirmation email."
              : "You can close this tab."}
          </p>
        </div>
      </section>
    );
  }

  const status = data?.status || {};
  const links = data?.links || {};
  const ready = Boolean(data?.ready && links.verify && links.portal);

  return (
    <section className="se-finalize">
      <div className="se-finalize__card">
        <p className="se-finalize__eyebrow">Your Trip Checklist</p>
        <h1 className="se-finalize__title">
          {firstName ? `Almost there, ${firstName}.` : "Almost there."}
        </h1>
        <p className="se-finalize__body">
          Two quick steps lock in your reservation.{" "}
          {newTab
            ? "Each step opens a new tab. Come back here to track your progress."
            : "You\u2019ll come right back here after each step."}{" "}
          Once both are complete, we&rsquo;ll send you a final confirmation
          email.
        </p>

        {ready ? (
          <div className="se-finalize__steps">
            <StepCard
              stepNumber={1}
              title="Verify your ID"
              description="A quick identity check that takes about 60 seconds."
              cta="Verify My ID"
              href={links.verify}
              done={Boolean(status.identityVerified)}
              confirming={Boolean(visited.verify && !status.identityVerified)}
              onOpen={() => markVisited("verify")}
              newTab={newTab}
            />
            <StepCard
              stepNumber={2}
              title="Sign the rental agreement"
              description={'In your guest portal, click "Complete check-in form" at the top right to start. Completing the short form signs your rental agreement.'}
              cta="Review and Sign"
              href={links.portal}
              done={Boolean(status.rentalAgreementCompleted)}
              confirming={Boolean(visited.portal && !status.rentalAgreementCompleted)}
              onOpen={() => markVisited("portal")}
              newTab={newTab}
            />
          </div>
        ) : (
          <p className="se-finalize__loading">
            <span className="se-finalize__spinner" aria-hidden="true" />
            We&rsquo;re getting your reservation ready&hellip; this page will
            update automatically.
          </p>
        )}

        <p className="se-finalize__hint">
          Finished a step? This page updates on its own within a few seconds of
          you returning to it.
        </p>

        {ready && (
          <TripChecklist
            data={data}
            apiBase={getApiBase()}
            auth={paramsRef.current}
            firstStepNumber={3}
            newTab={newTab}
            onChanged={mergeTripData}
          />
        )}
      </div>
    </section>
  );
}
