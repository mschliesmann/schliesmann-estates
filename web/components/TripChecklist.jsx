"use client";

import { useState } from "react";
import AddToMyStay from "./AddToMyStay";

/**
 * Trip checklist: the part of the hub below the two finalize steps. Each
 * guest's dinner protein (by name, so the chef can set a place card for
 * everyone), one box for the kids, and the grocery order. The booking API
 * decides what a stay has; this component only draws what it is handed and
 * posts the guest's answers back.
 *
 * Form state lives here and is seeded once. The hub polls every few seconds,
 * and re-seeding from each poll would wipe out what the guest is typing.
 */

function Check() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function seedGuests(chef) {
  const saved = Array.isArray(chef.guests) ? chef.guests : [];
  const adults = saved.filter((g) => !g.kid);
  const kids = saved.filter((g) => g.kid);
  const row = (g, kid) => ({ name: g?.name || "", protein: g?.protein || "", kid });
  return [
    ...Array.from({ length: chef.adults }, (_, i) => row(adults[i], false)),
    ...Array.from({ length: chef.kids }, (_, i) => row(kids[i], true)),
  ];
}

async function save(apiBase, auth, payload) {
  const resp = await fetch(`${apiBase}/public/checklist`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...auth, ...payload }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data.ok) throw new Error(data.error || `HTTP ${resp.status}`);
  return data.checklist || {};
}

function ProteinCard({ stepNumber, chef, apiBase, auth }) {
  const [guests, setGuests] = useState(() => seedGuests(chef));
  const [kidsNotes, setKidsNotes] = useState(chef.kidsNotes || "");
  const [done, setDone] = useState(Boolean(chef.done));
  const [state, setState] = useState("idle"); // idle | saving | saved | error
  const filled = guests.filter((g) => g.name.trim() && g.protein).length;

  const setRow = (index, patch) => {
    setGuests((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    setState("idle");
  };

  const onSave = async () => {
    setState("saving");
    try {
      const next = await save(apiBase, auth, { guests, kidsNotes });
      setDone(Boolean(next.chef?.done));
      setState("saved");
    } catch {
      setState("error");
    }
  };

  let adultNumber = 0;
  let kidNumber = 0;
  return (
    <div className={`se-finalize__step se-trip${done ? " is-done" : ""}`}>
      <div className="se-finalize__step-badge" aria-hidden="true">{done ? <Check /> : <span>{stepNumber}</span>}</div>
      <h2 className="se-finalize__step-title">Pick everyone&rsquo;s dinner protein</h2>
      <p className="se-finalize__step-desc">
        Your private chef 5-course dinner{chef.night ? ` is ${chef.night}` : ""}. Add each
        person&rsquo;s name and pick, and your chef builds a custom menu from there, with a place
        card for everyone.
        {chef.dueBy ? ` We need these by ${chef.dueBy}.` : " We need these as soon as you can."}
      </p>

      <div className="se-trip__rows">
        {guests.map((guest, index) => {
          const label = guest.kid ? `Kid ${(kidNumber += 1)}` : `Adult ${(adultNumber += 1)}`;
          return (
            <div className="se-trip__row" key={index}>
              <input
                className="se-trip__input"
                type="text"
                maxLength={60}
                autoComplete="off"
                placeholder={`${label} name`}
                aria-label={`${label} name`}
                value={guest.name}
                onChange={(event) => setRow(index, { name: event.target.value })}
              />
              <select
                className="se-trip__select"
                aria-label={`${label} protein`}
                value={guest.protein}
                onChange={(event) => setRow(index, { protein: event.target.value })}
              >
                <option value="">Protein</option>
                {chef.proteins.map((protein) => (
                  <option key={protein} value={protein}>{protein}</option>
                ))}
              </select>
            </div>
          );
        })}
      </div>

      <label className="se-trip__label" htmlFor="se-trip-kids">
        Anything for the kids, or allergies we should know about?
      </label>
      <textarea
        id="se-trip-kids"
        className="se-trip__input se-trip__textarea"
        rows={3}
        maxLength={600}
        value={kidsNotes}
        onChange={(event) => {
          setKidsNotes(event.target.value);
          setState("idle");
        }}
      />

      <button type="button" className="se-finalize__btn" onClick={onSave} disabled={state === "saving"}>
        {state === "saving" ? "Saving…" : "Save Picks"}
      </button>
      <p className={`se-trip__note${state === "error" ? " is-error" : ""}`} role="status">
        {state === "error"
          ? "That didn’t save. Check your connection and try again."
          : state === "saved"
            ? done
              ? `Saved. Everyone is set.${chef.changesBy ? ` You can change picks until ${chef.changesBy}.` : ""}`
              : `Saved ${filled} of ${guests.length}. Come back any time to finish.`
            : `${filled} of ${guests.length} picked. You can save and come back.`}
      </p>
    </div>
  );
}

function GroceryCard({ stepNumber, grocery, apiBase, auth, newTab }) {
  const [status, setStatus] = useState(grocery.status || "");
  const [state, setState] = useState("idle");
  const done = status === "ordered" || status === "no_thanks";

  const choose = async (next) => {
    setState("saving");
    try {
      const saved = await save(apiBase, auth, { grocery: next });
      setStatus(saved.grocery?.status || "");
      setState("idle");
    } catch {
      setState("error");
    }
  };

  return (
    <div className={`se-finalize__step se-trip${done ? " is-done" : ""}`}>
      <div className="se-finalize__step-badge" aria-hidden="true">{done ? <Check /> : <span>{stepNumber}</span>}</div>
      <h2 className="se-finalize__step-title">Place your grocery order</h2>
      {done ? (
        <>
          <p className="se-finalize__step-status is-done">
            {status === "ordered" ? "Order placed. We’ll pick it up and stock the lodge." : "Got it. You’re bringing your own."}
          </p>
          <button type="button" className="se-trip__link" onClick={() => choose("")} disabled={state === "saving"}>
            Change this
          </button>
        </>
      ) : (
        <>
          <p className="se-finalize__step-desc">
            Order online from Marketplace Foods on {grocery.from} or {grocery.to} and set pickup
            for {grocery.pickup}. We handle the pickup and stock the fridge and pantry.
          </p>
          {grocery.open ? (
            <div className="se-trip__actions">
              <a
                className="se-finalize__btn"
                href={grocery.url}
                {...(newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              >
                Order on Marketplace Foods
              </a>
              <button type="button" className="se-finalize__btn se-trip__btn-quiet" onClick={() => choose("ordered")} disabled={state === "saving"}>
                I&rsquo;ve Placed My Order
              </button>
            </div>
          ) : (
            <p className="se-trip__note">Ordering opens {grocery.from}.</p>
          )}
          <button type="button" className="se-trip__link" onClick={() => choose("no_thanks")} disabled={state === "saving"}>
            No thanks, I&rsquo;m bringing my own groceries
          </button>
        </>
      )}
      {state === "error" && (
        <p className="se-trip__note is-error" role="status">That didn&rsquo;t save. Check your connection and try again.</p>
      )}
    </div>
  );
}

export default function TripChecklist({ data, apiBase, auth, firstStepNumber = 3, newTab = true, onChanged }) {
  const checklist = data?.checklist || null;
  const query = `ref=${encodeURIComponent(auth.ref)}&token=${encodeURIComponent(auth.token)}`;
  const signed = Boolean(data?.status?.rentalAgreementCompleted && data?.links?.portal);
  let step = firstStepNumber;

  return (
    <>
      {checklist && (checklist.chef || checklist.grocery) && (
        <div className="se-finalize__steps">
          {checklist.chef && <ProteinCard stepNumber={step++} chef={checklist.chef} apiBase={apiBase} auth={auth} />}
          {checklist.grocery && (
            <GroceryCard stepNumber={step++} grocery={checklist.grocery} apiBase={apiBase} auth={auth} newTab={newTab} />
          )}
        </div>
      )}

      <AddToMyStay addOns={data?.addOns} apiBase={apiBase} auth={auth} onChanged={onChanged} />

      <div className="se-trip__docs">
        {data?.hasItinerary && (
          <p className="se-trip__doc-row">
            <a className="se-trip__outline" href={`${apiBase}/public/itinerary-pdf?${query}`} target="_blank" rel="noopener noreferrer">
              Itinerary PDF
            </a>
            <a className="se-trip__outline" href={`${apiBase}/public/trip-calendar?${query}`}>
              Add to Calendar
            </a>
          </p>
        )}
        <p className="se-trip__doc-links">
          {signed ? (
            <a href={data.links.portal} target="_blank" rel="noopener noreferrer">Your signed rental agreement</a>
          ) : (
            <a href="/docs/nick-lake-lodge-rental-agreement.pdf" target="_blank" rel="noopener noreferrer">Rental agreement</a>
          )}
          <span aria-hidden="true"> &bull; </span>
          <a href="/terms-conditions" target="_blank" rel="noopener noreferrer">Cancellation policy</a>
        </p>
      </div>
    </>
  );
}
