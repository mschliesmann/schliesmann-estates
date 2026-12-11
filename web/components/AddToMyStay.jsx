"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Add to My Stay: extras a booked guest can still add from the trip
 * checklist. The booking API decides what is on offer and what it costs.
 * An "instant" item is priced by the API, shown on a confirm step with the
 * saved card and the total, and charged only when the guest confirms. A
 * "request" item opens an email to us instead.
 *
 * The guest can also pay with a different card. That hands off to Stripe's
 * own payment page (we never see the card number) and comes back here with
 * ?added=<session id>, which this component confirms with the API.
 */

const money = (cents) =>
  `$${(Number(cents || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const ERRORS = {
  card_declined: "That card didn\u2019t go through, so nothing was added. You can pay with a different card below.",
  no_card: "We don\u2019t have a saved card for this reservation. Tap Pay with a different card.",
  needs_attention: "Your payment went through, but we need to finish adding this by hand. We\u2019ll be in touch shortly.",
  not_paid: "That payment didn\u2019t complete, so nothing was added.",
  request_only: "This one is close enough to your stay that we need to confirm it first. Reply to your confirmation email and we’ll set it up.",
  already_in_progress: "This is already being added. Give it a moment and refresh the page.",
  reservation_inactive: "This reservation isn’t active. Text us at 715-600-2447.",
  plates_invalid: "Check the number of plates and try again.",
  riders_invalid: "Check the number of riders and try again.",
  players_invalid: "Check the number of players and try again.",
};
const errorText = (code) => ERRORS[code] || "That didn’t work. Try again in a moment.";

async function post(apiBase, path, payload) {
  const resp = await fetch(`${apiBase}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data.ok) {
    const error = new Error(data.error || `HTTP ${resp.status}`);
    error.code = data.error || "";
    throw error;
  }
  return data;
}

function seed(fields) {
  const out = {};
  for (const field of fields || []) {
    out[field.name] = field.type === "select" ? String(field.options?.[0]?.value ?? "") : String(field.value ?? "");
  }
  return out;
}

function Item({ item, apiBase, auth, onAdded }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState(() => seed(item.fields));
  const [quote, setQuote] = useState(null); // { quote, card }
  const [state, setState] = useState("idle"); // idle | pricing | charging | leaving
  const [error, setError] = useState("");

  if (item.mode !== "instant") {
    const href = `mailto:support@schliesmannestates.com?subject=${encodeURIComponent(`Add to my stay (${auth.ref}): ${item.title}`)}`;
    return (
      <div className="se-add__item">
        <div className="se-add__head">
          <p className="se-add__title">{item.title}</p>
          <a className="se-add__btn" href={href}>Request</a>
        </div>
      </div>
    );
  }

  const change = (name, value) => {
    setInput((current) => ({ ...current, [name]: value }));
    setQuote(null);
    setError("");
  };

  const price = async () => {
    setState("pricing");
    setError("");
    try {
      setQuote(await post(apiBase, "/public/add-on-quote", { ...auth, id: item.id, input }));
    } catch (err) {
      setError(errorText(err.code));
    }
    setState("idle");
  };

  const charge = async () => {
    setState("charging");
    setError("");
    try {
      const result = await post(apiBase, "/public/add-on-charge", {
        ...auth,
        id: item.id,
        input,
        expected_total_cents: quote.quote.totalCents,
      });
      onAdded(result);
      return;
    } catch (err) {
      if (err.code === "price_changed") {
        setQuote(null);
        setError("The price updated. Tap See Total again.");
      } else {
        setError(errorText(err.code));
      }
    }
    setState("idle");
  };

  // Hands off to Stripe's payment page for this exact total.
  const payAnotherWay = async () => {
    setState("leaving");
    setError("");
    try {
      const result = await post(apiBase, "/public/add-on-checkout", {
        ...auth,
        id: item.id,
        input,
        expected_total_cents: quote.quote.totalCents,
      });
      window.location.assign(result.url);
      return;
    } catch (err) {
      if (err.code === "price_changed") {
        setQuote(null);
        setError("The price updated. Tap See Total again.");
      } else {
        setError(errorText(err.code));
      }
    }
    setState("idle");
  };
  const busy = state === "charging" || state === "leaving";

  return (
    <div className={`se-add__item${open ? " is-open" : ""}`}>
      <div className="se-add__head">
        <div>
          <p className="se-add__title">{item.title}</p>
          {item.price && <p className="se-add__price">{item.price}</p>}
        </div>
        {!open && (
          <button type="button" className="se-add__btn" onClick={() => setOpen(true)}>Add</button>
        )}
      </div>

      {open && (
        <div className="se-add__body">
          {(item.fields || []).map((field) => (
            <label className="se-add__field" key={field.name}>
              <span>{field.label}</span>
              {field.type === "select" ? (
                <select className="se-trip__select" value={input[field.name]} onChange={(event) => change(field.name, event.target.value)}>
                  {field.options.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              ) : (
                <input
                  className="se-trip__input"
                  type="number"
                  inputMode="numeric"
                  min={field.min}
                  max={field.max}
                  value={input[field.name]}
                  onChange={(event) => change(field.name, event.target.value)}
                />
              )}
            </label>
          ))}

          {quote ? (
            <div className="se-add__confirm">
              {quote.quote.lines.map((line) => (
                <p className="se-add__line" key={line.label}><span>{line.label}</span><span>{money(line.cents)}</span></p>
              ))}
              <p className="se-add__line"><span>Sales tax (WI 5.5%)</span><span>{money(quote.quote.taxCents)}</span></p>
              <p className="se-add__line is-total"><span>Total</span><span>{money(quote.quote.totalCents)}</span></p>
              <p className="se-add__card">
                {quote.card
                  ? `This charges your ${quote.card.label} now. We\u2019ll email your receipt.`
                  : "You\u2019ll enter your card on our secure payment page. We\u2019ll email your receipt."}
              </p>
              <div className="se-trip__actions">
                {quote.card ? (
                  <button type="button" className="se-finalize__btn" onClick={charge} disabled={busy}>
                    {state === "charging" ? "Adding\u2026" : `Confirm and Pay ${money(quote.quote.totalCents)}`}
                  </button>
                ) : (
                  <button type="button" className="se-finalize__btn" onClick={payAnotherWay} disabled={busy}>
                    {state === "leaving" ? "Opening\u2026" : `Continue to Payment, ${money(quote.quote.totalCents)}`}
                  </button>
                )}
                {quote.card && (
                  <button type="button" className="se-trip__link" onClick={payAnotherWay} disabled={busy}>
                    {state === "leaving" ? "Opening the payment page\u2026" : "Pay with a different card"}
                  </button>
                )}
                <button type="button" className="se-trip__link" onClick={() => { setQuote(null); setOpen(false); setError(""); }} disabled={busy}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="se-trip__actions">
              <button type="button" className="se-finalize__btn se-trip__btn-quiet" onClick={price} disabled={state === "pricing"}>
                {state === "pricing" ? "Pricing…" : "See Total"}
              </button>
              <button type="button" className="se-trip__link" onClick={() => { setOpen(false); setError(""); }}>Cancel</button>
            </div>
          )}
          {error && <p className="se-trip__note is-error" role="alert">{error}</p>}
        </div>
      )}
    </div>
  );
}

export default function AddToMyStay({ addOns, apiBase, auth, onChanged }) {
  const ref = useRef(null);
  const [added, setAdded] = useState(null);
  const [returning, setReturning] = useState(""); // "" | "checking" | error text

  // The confirmation email links straight here.
  useEffect(() => {
    if (window.location.hash === "#add-to-my-stay") ref.current?.scrollIntoView({ block: "start" });
  }, []);

  // Back from Stripe's payment page: confirm the payment and fold in the
  // refreshed checklist. The session id is taken out of the address bar so a
  // refresh does not ask again (asking twice is harmless, just pointless).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("added");
    if (!sessionId) return;
    params.delete("added");
    window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}${window.location.hash}`);
    setReturning("checking");
    post(apiBase, "/public/add-on-checkout-complete", { ...auth, session_id: sessionId })
      .then((result) => {
        setAdded(result.purchase);
        setReturning("");
        onChanged?.(result);
        ref.current?.scrollIntoView({ block: "start" });
      })
      .catch((err) => setReturning(errorText(err.code)));
    // Runs once on arrival; auth and apiBase do not change for the page's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!addOns?.items?.length && !added && !returning) return null;

  return (
    <div className="se-add" id="add-to-my-stay" ref={ref}>
      <h2 className="se-add__heading">Want to add anything to your stay?</h2>
      <p className="se-add__sub">
        {addOns?.card
          ? `Pick what you\u2019d like. You\u2019ll see the total before your ${addOns.card.label} is charged, or you can pay with a different card.`
          : "Pick what you\u2019d like. You\u2019ll see the total before you pay."}
      </p>
      {returning === "checking" && (
        <p className="se-add__done" role="status">Payment received. Adding it to your stay&hellip;</p>
      )}
      {returning && returning !== "checking" && (
        <p className="se-trip__note is-error" role="alert">{returning}</p>
      )}
      {added && (
        <p className="se-add__done" role="status">
          {added.title} is added. {money(added.totalCents)} was charged and your receipt is on its way.
        </p>
      )}
      {(addOns?.items || []).map((item) => (
        <Item
          key={item.id}
          item={item}
          apiBase={apiBase}
          auth={auth}
          onAdded={(result) => {
            setAdded(result.purchase);
            onChanged?.(result);
          }}
        />
      ))}
    </div>
  );
}
