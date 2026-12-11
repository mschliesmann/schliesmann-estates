"use client";

import { useEffect, useState } from "react";
import "./waitlist.css";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Booking waitlist form. Posts to /api/waitlist, which saves the signup in
 * the booking service (the system of record, Firestore "waitlist"), adds a
 * row to the SE Guestbook sheet (Website Leads) and emails the guest.
 *
 * Fall 2027 is the active waitlist: Winter 2026/27 and Summer 2027 book
 * directly from the season picker. Older keys still resolve so old emails
 * and bookmarks keep working.
 */
const SEASON_LABELS = {
  "fall-2027": "Fall 2027",
  "summer-2027": "Summer 2027",
  fall: "Fall 2026",
  winter: "Winter"
};

export default function WaitlistForm() {
  const [season, setSeason] = useState("fall-2027");
  const [interest, setInterest] = useState(""); // e.g. "chef-dinner"
  const [form, setForm] = useState({
    name: "",
    email: "",
    dates: "",
    groupSize: "",
    notes: "",
    company: "" // honeypot
  });
  const [status, setStatus] = useState("idle"); // idle | submitting | success | error
  const [error, setError] = useState("");
  // One id per page load, reused on retry, so a retry cannot add a second Guestbook row.
  const [submissionId] = useState(() => `wl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const s = params.get("season");
      if (s && SEASON_LABELS[s]) setSeason(s);
      const i = params.get("interest");
      if (i) setInterest(i);
    } catch {}
  }, []);

  const isChef = interest === "chef-dinner";

  function update(e) {
    setForm(f => ({ ...f, [e.target.name]: e.target.value }));
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError("");

    if (!form.name.trim() || !EMAIL_RE.test(form.email.trim())) {
      setError("Please enter your name and a valid email.");
      return;
    }
    // Rough dates and group size are required too (Adam, 2026-12-05). Only
    // "Anything else?" is optional.
    if (!form.dates.trim() || !form.groupSize.trim()) {
      setError("Please add your rough dates and group size.");
      return;
    }

    setStatus("submitting");
    try {
      // One call: the site saves the signup, adds it to the Guestbook and
      // emails the guest (app/api/waitlist/route.js).
      const query = new URLSearchParams(window.location.search);
      const resp = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          season: isChef ? "" : season,
          interest,
          submissionId,
          page: window.location.origin + window.location.pathname,
          utmSource: query.get("utm_source") || "",
          utmMedium: query.get("utm_medium") || "",
          utmCampaign: query.get("utm_campaign") || ""
        })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) throw new Error(data.error || "Something went wrong.");
      setStatus("success");
    } catch (err) {
      setStatus("error");
      setError(err.message || "Something went wrong. Please try again.");
    }
  }

  const seasonLabel = SEASON_LABELS[season] || "Fall 2027";

  if (status === "success") {
    return (
      <div className="se-waitlist">
        <div className="se-waitlist__inner se-waitlist__success">
          <p className="se-waitlist__eyebrow" style={{ color: "#B59A5C" }}>Schliesmann Estates</p>
          <h1 className="se-waitlist__title">You're on the list</h1>
          <p className="se-waitlist__lead">
            Keep an eye on your inbox. We'll keep you posted the moment your desired
            dates open.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="se-waitlist">
      <div className="se-waitlist__inner">
        <p className="se-waitlist__eyebrow" style={{ color: "#B59A5C" }}>Schliesmann Estates</p>
        <h1 className="se-waitlist__title">{isChef ? "Join the Private Chef Waitlist" : "Join the Waitlist"}</h1>
        <p className="se-waitlist__lead">
          {isChef
            ? "Private chef dinners on their own open at Nick Lake Lodge in winter 2027. Join the waitlist and you'll be first to know the moment reservations are available."
            : `${seasonLabel} at Nick Lake Lodge is not open for booking yet. Join the waitlist and you'll be first in line when dates release.`}
        </p>

        <form className="se-waitlist__form" onSubmit={onSubmit} noValidate>
          <div className="se-waitlist__row se-waitlist__row--2">
            <label>
              Name*
              <input name="name" value={form.name} onChange={update} required />
            </label>
            <label>
              Email*
              <input name="email" type="email" value={form.email} onChange={update} required />
            </label>
          </div>

          <div className="se-waitlist__row se-waitlist__row--2">
            <label>
              Rough dates*
              <input name="dates" value={form.dates} onChange={update} placeholder="e.g. mid-July" required />
            </label>
            <label>
              Group size*
              <input name="groupSize" value={form.groupSize} onChange={update} placeholder="e.g. 8 adults, 4 kids" required />
            </label>
          </div>

          <div className="se-waitlist__row">
            <label>
              Anything else?
              <textarea name="notes" rows={4} value={form.notes} onChange={update} />
            </label>
          </div>

          <input
            className="se-waitlist__hp"
            type="text"
            name="company"
            value={form.company}
            onChange={update}
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
          />

          {error ? <p className="se-waitlist__error">{error}</p> : null}

          <button className="se-waitlist__submit" type="submit" disabled={status === "submitting"}>
            {status === "submitting" ? "Joining…" : "Join the Waitlist"}
          </button>
        </form>
      </div>
    </div>
  );
}
