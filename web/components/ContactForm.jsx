"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Custom contact form replacing the old embedded form block.
 * Fields: first name, last name, email (required), phone (required),
 * "How can we help?" (required), the offers opt-in, plus a honeypot.
 * Styled by app/contact-us/contact.css (.se-form-block scope).
 * Submits to /api/contact (Resend-backed email), which also writes the
 * message to the SE Guestbook sheet (Website Leads tab). The submission
 * id is made once per page load, so a retry cannot add a second row.
 */
export default function ContactForm() {
  const router = useRouter();
  const [status, setStatus] = useState("idle"); // idle | sending | error
  const submissionId = useRef("");

  async function onSubmit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    if (!submissionId.current) {
      submissionId.current =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `c-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
    const query = new URLSearchParams(window.location.search);
    data.submissionId = submissionId.current;
    data.page = window.location.origin + window.location.pathname;
    data.utmSource = query.get("utm_source") || "";
    data.utmMedium = query.get("utm_medium") || "";
    data.utmCampaign = query.get("utm_campaign") || "";
    setStatus("sending");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      router.push("/contact-us-thank-you");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="se-form-block">
      <form className="form-wrapper" onSubmit={onSubmit}>
        <div className="se-field">
          <label htmlFor="se-fname">First name</label>
          <input type="text" id="se-fname" name="fname" autoComplete="given-name" />
        </div>

        <div className="se-field">
          <label htmlFor="se-lname">Last name</label>
          <input type="text" id="se-lname" name="lname" autoComplete="family-name" />
        </div>

        <div className="se-field">
          <label htmlFor="se-email">
            Email <span className="se-req" aria-hidden="true">*</span>
          </label>
          <input type="email" id="se-email" name="email" required autoComplete="email" inputMode="email" />
        </div>

        <div className="se-field">
          <label htmlFor="se-phone">
            Phone <span className="se-req" aria-hidden="true">*</span>
          </label>
          <input type="tel" id="se-phone" name="phone" required autoComplete="tel" inputMode="tel" />
        </div>

        <div className="se-field se-field--full">
          <label htmlFor="se-message">
            How can we help? <span className="se-req" aria-hidden="true">*</span>
          </label>
          <textarea id="se-message" name="message" required rows={5} />
        </div>

        <div className="se-field se-field--full">
          <label className="se-consent" htmlFor="se-consent">
            <input type="checkbox" id="se-consent" name="consent" value="yes" />
            <span>Send me early access and seasonal offers from Schliesmann Estates.</span>
          </label>
        </div>

        {/* Honeypot: humans never see or fill this */}
        <div className="se-hp" aria-hidden="true">
          <label htmlFor="se-company">Company</label>
          <input type="text" id="se-company" name="company" tabIndex={-1} autoComplete="off" />
        </div>

        {status === "error" && (
          <p className="se-form-error se-field--full" role="alert">
            Something went wrong sending your message. Please try again, or
            call <a href="tel:+17156002447">(715) 600-2447</a> or email{" "}
            <a href="mailto:support@schliesmannestates.com">support@schliesmannestates.com</a>.
          </p>
        )}

        <div className="form-button-wrapper se-field--full">
          <button type="submit" disabled={status === "sending"}>
            {status === "sending" ? "Sending…" : "Send Message"}
          </button>
        </div>
      </form>
    </div>
  );
}
