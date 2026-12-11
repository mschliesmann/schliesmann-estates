"use client";

import { useId, useState } from "react";

/**
 * Newsletter signup. Posts to /api/newsletter, which adds the contact to the
 * Resend segment and writes the subscriber to the SE Guestbook sheet
 * (Newsletter Subscribers tab). First and last name are both required so
 * every subscriber in the Guestbook has a full name (Adam, Dec 2026; replaces
 * the earlier first-name-only call). Styled by footer.css.
 */
export default function NewsletterForm() {
  const [status, setStatus] = useState("idle"); // idle | sending | done | error
  // The form can render twice on one page (/newsletter hero + footer), so ids must be unique.
  const uid = useId();
  const firstId = `se-nl-first-${uid}`;
  const lastId = `se-nl-last-${uid}`;
  const emailId = `se-nl-email-${uid}`;

  async function onSubmit(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setStatus("sending");
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: data.get("email"),
          firstName: data.get("firstName"),
          lastName: data.get("lastName"),
          page: window.location.origin + window.location.pathname
        })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setStatus("done");
    } catch {
      setStatus("error");
    }
  }

  if (status === "done") {
    return (
      <p className="se-footer__nl-success" role="status">
        ✓ You're on the list. Welcome to the Schliesmann Estates family.
      </p>
    );
  }

  const hidden = { position: "absolute", left: "-9999px" };

  return (
    <>
      <form className="se-footer__nl-form" onSubmit={onSubmit}>
        <label htmlFor={firstId} className="se-sr-only" style={hidden}>
          First Name
        </label>
        <input
          id={firstId}
          className="se-footer__nl-name se-footer__nl-half"
          type="text"
          name="firstName"
          placeholder="First Name"
          required
          maxLength={60}
          autoComplete="given-name"
        />
        <label htmlFor={lastId} className="se-sr-only" style={hidden}>
          Last Name
        </label>
        <input
          id={lastId}
          className="se-footer__nl-name se-footer__nl-half"
          type="text"
          name="lastName"
          placeholder="Last Name"
          required
          maxLength={60}
          autoComplete="family-name"
        />
        <label htmlFor={emailId} className="se-sr-only" style={hidden}>
          Email Address
        </label>
        <input
          id={emailId}
          type="email"
          name="email"
          placeholder="Email Address"
          required
          autoComplete="email"
        />
        <button type="submit" disabled={status === "sending"}>
          {status === "sending" ? "Joining…" : "Subscribe"}
        </button>
      </form>
      {status === "error" ? (
        <p className="se-footer__nl-error" role="alert">
          Something went wrong. Please try again, or email{" "}
          <a href="mailto:support@schliesmannestates.com">support@schliesmannestates.com</a>.
        </p>
      ) : (
        <p className="se-footer__nl-fine">No spam, ever. Unsubscribe anytime.</p>
      )}
    </>
  );
}
