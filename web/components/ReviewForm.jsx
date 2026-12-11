"use client";

import { useState } from "react";

/**
 * Guest review form for direct bookers (see app/api/review/route.js for why
 * this exists). Styled by app/review/review.css (.se-review-page scope), which
 * borrows the contact form treatment so the two forms read as one family.
 *
 * The photo is resized in the browser to a 1600px JPEG before upload so the
 * request stays small and the guest never sees an "image too large" error.
 * Success is shown inline; there is no separate thank-you page.
 */

const MAX_EDGE = 1600;
const JPEG_QUALITY = 0.85;
const STAR_LABELS = ["", "Not great", "Fair", "Good", "Very good", "Loved it"];

function monthOptions() {
  const now = new Date();
  const out = [];
  for (let i = 0; i < 18; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push(d.toLocaleDateString("en-US", { month: "long", year: "numeric" }));
  }
  return out;
}

async function shrinkPhoto(file) {
  if (!file) return null;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d").drawImage(bitmap, 0, 0, w, h);
  const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
  return { type: "image/jpeg", base64: dataUrl.split(",")[1] };
}

export default function ReviewForm() {
  const [status, setStatus] = useState("idle"); // idle | sending | done | error
  const [errorMsg, setErrorMsg] = useState("");
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [photoName, setPhotoName] = useState("");

  async function onSubmit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());

    if (!rating) {
      setErrorMsg("Pick a star rating first.");
      setStatus("error");
      return;
    }

    setStatus("sending");
    setErrorMsg("");
    try {
      const file = form.elements.photo?.files?.[0];
      let photo = null;
      if (file) {
        try {
          photo = await shrinkPhoto(file);
        } catch {
          // A photo that will not decode (HEIC on some browsers) is not worth
          // failing the review over. Send the words without it.
          photo = null;
        }
      }

      const res = await fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: data.firstName,
          lastName: data.lastName,
          email: data.email,
          stayMonth: data.stayMonth,
          rating,
          review: data.review,
          company: data.company,
          photo
        })
      });
      if (!res.ok) {
        const detail = await res.json().catch(() => ({}));
        throw new Error(detail.error || `HTTP ${res.status}`);
      }
      setStatus("done");
    } catch (err) {
      setErrorMsg(err?.message || "");
      setStatus("error");
    }
  }

  if (status === "done") {
    return (
      <div className="se-form-block">
        <div className="form-wrapper se-review-thanks" role="status">
          <div className="se-tag">Thank you</div>
          <h2 className="se-h2">We really appreciate it.</h2>
          <p className="se-sub">
            Your review is on its way to us. It will show up on our reviews page
            once we add it, usually within a few days.
          </p>
          <p className="se-sub">
            The lake will be here when you are ready to come back.
          </p>
        </div>
      </div>
    );
  }

  const shown = hover || rating;

  return (
    <div className="se-form-block">
      <form className="form-wrapper" onSubmit={onSubmit}>
        <div className="se-field">
          <label className="title" htmlFor="se-rv-fname">
            Name <span className="description required">(required)</span>
          </label>
          <div className="se-name-grid">
            <div>
              <input type="text" id="se-rv-fname" name="firstName" required autoComplete="given-name" />
              <div className="caption-text">First Name</div>
            </div>
            <div>
              <input type="text" id="se-rv-lname" name="lastName" autoComplete="family-name" />
              <div className="caption-text">Last Name</div>
            </div>
          </div>
        </div>

        <div className="se-field">
          <label className="title" htmlFor="se-rv-email">
            Email <span className="description required">(required)</span>
          </label>
          <input type="email" id="se-rv-email" name="email" required autoComplete="email" />
          <div className="caption-text">Only used to match your stay. Never shown publicly.</div>
        </div>

        <div className="se-field">
          <label className="title" htmlFor="se-rv-month">When did you stay?</label>
          <select id="se-rv-month" name="stayMonth" defaultValue="">
            <option value="">Pick a month</option>
            {monthOptions().map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>

        <fieldset className="se-field se-stars-field">
          <legend>
            Your rating <span className="description required">(required)</span>
          </legend>
          <div className="se-stars" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                type="button"
                key={n}
                className={`se-star${shown >= n ? " is-on" : ""}`}
                aria-label={`${n} star${n === 1 ? "" : "s"}`}
                aria-pressed={rating === n}
                onMouseEnter={() => setHover(n)}
                onFocus={() => setHover(n)}
                onBlur={() => setHover(0)}
                onClick={() => setRating(n)}
              >
                ★
              </button>
            ))}
            <span className="se-star-label" aria-live="polite">{STAR_LABELS[shown]}</span>
          </div>
        </fieldset>

        <div className="se-field">
          <label className="title" htmlFor="se-rv-review">
            Your review <span className="description required">(required)</span>
          </label>
          <textarea
            id="se-rv-review"
            name="review"
            required
            minLength={20}
            maxLength={2500}
            rows={6}
            placeholder="What stood out? The lake, the fire, the quiet, the space for everyone?"
          />
        </div>

        <div className="se-field">
          <label className="title" htmlFor="se-rv-photo">
            Add a photo <span className="description">(optional)</span>
          </label>
          <label className="se-file">
            <input
              type="file"
              id="se-rv-photo"
              name="photo"
              accept="image/jpeg,image/png,image/webp,image/heic"
              onChange={(e) => setPhotoName(e.target.files?.[0]?.name || "")}
            />
            <span className="se-file-btn">Choose a photo</span>
            <span className="se-file-name">{photoName || "No photo chosen"}</span>
          </label>
          <div className="caption-text">One favorite shot from your trip. We may show it with your review.</div>
        </div>

        {/* Honeypot: humans never see or fill this */}
        <div className="se-hp" aria-hidden="true">
          <label htmlFor="se-rv-company">Company</label>
          <input type="text" id="se-rv-company" name="company" tabIndex={-1} autoComplete="off" />
        </div>

        {status === "error" && (
          <p className="se-form-error" role="alert">
            {errorMsg || "Something went wrong sending your review."} If it keeps happening,
            email it to{" "}
            <a href="mailto:support@schliesmannestates.com">support@schliesmannestates.com</a>{" "}
            and we will add it for you.
          </p>
        )}

        <p className="se-review-note">
          By submitting, you are letting us share your first name, rating, review and photo
          on schliesmannestates.com.
        </p>

        <div className="form-button-wrapper">
          <button type="submit" disabled={status === "sending"}>
            {status === "sending" ? "Sending…" : "Submit Review"}
          </button>
        </div>
      </form>
    </div>
  );
}
