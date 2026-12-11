"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FISH_FEAST_HOMEPAGE, FISH_FEAST_PATH } from "@/lib/fish-feast";
import WEEKENDS from "@/lib/fish-feast-weekends.json";
import "./ff-banner.css";

/**
 * Site-wide Ice Fish & Feast banner (winter 2027). Rendered by app/layout.jsx as
 * the first thing inside <main>, on the pages listed below. It stays off the
 * Ice Fish & Feast page itself and off the booking steps. Turns off with
 * FISH_FEAST_HOMEPAGE in lib/fish-feast.js (after March 15).
 *
 * "X of 11 weekends left" is live. The weekend table comes from
 * lib/fish-feast-weekends.json (written by tools/fish-and-feast/gen.py) and
 * is checked against the Hostaway calendar through the same public
 * availability feed the Ice Fish & Feast page uses. A weekend counts as gone when
 * every arrival option has a taken night, or when gen.py marks it sold. The
 * answer is kept for 30 minutes per visitor, and if the feed fails the banner
 * falls back to the weekends gen.py has open. The same number is written into
 * any [data-ff-weekends-left] on the page (the homepage Ice Fish & Feast section).
 *
 * The banner wears red for the whole winter offer (Adam, 2026-11-25), through
 * HOLIDAY_LOOK_UNTIL. Brand gold is the look after that date.
 */
const TOTAL = WEEKENDS.length;
const FALLBACK_LEFT = WEEKENDS.filter((w) => !w.sold).length;
const AVAIL = "/api/booking/public/availability?startDate=2027-01-01&endDate=2027-03-16";
const CACHE_KEY = "se-ff-weekends-left";
const CACHE_MS = 30 * 60 * 1000;
const HOLIDAY_LOOK_UNTIL = Date.UTC(2027, 2, 16, 6); // through March 15, Central time: the whole offer

const SHOW_ON = new Set([
  "/",
  "/nick-lake-lodge",
  "/private-chef-experience",
  "/utv-adventure",
  "/family-photography",
  "/grocery-stock",
  "/golf-packages",
  "/about-us",
  "/reviews",
  "/contact-us",
  "/newsletter"
]);

function nightsOf(checkIn, checkOut) {
  const out = [];
  const day = new Date(`${checkIn}T12:00:00Z`);
  const end = new Date(`${checkOut}T12:00:00Z`);
  while (day < end) {
    out.push(day.toISOString().slice(0, 10));
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return out;
}

function countOpen(blockedDates) {
  const blocked = new Set(blockedDates || []);
  return WEEKENDS.filter(
    (w) => !w.sold && w.options.some(([a, b]) => nightsOf(a, b).every((night) => !blocked.has(night)))
  ).length;
}

function Snowflake() {
  return (
    <svg className="se-ffb__flake" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M12 2L12 22M20.7 7L3.3 17M20.7 17L3.3 7M12 5.7L10 3.5M12 5.7L14 3.5M17.5 8.8L18.4 6M17.5 8.8L20.4 9.5M17.5 15.1L20.4 14.5M17.5 15.1L18.4 18M12 18.3L14 20.5M12 18.3L10 20.5M6.5 15.2L5.6 18M6.5 15.2L3.6 14.5M6.5 8.8L3.6 9.5M6.5 8.8L5.6 6" />
    </svg>
  );
}

export default function FishFeastBanner() {
  const pathname = usePathname() || "/";
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const show = FISH_FEAST_HOMEPAGE && SHOW_ON.has(path);

  const [left, setLeft] = useState(FALLBACK_LEFT);
  const [holiday, setHoliday] = useState(true);

  // Count the open weekends once per visit (cached for 30 minutes).
  useEffect(() => {
    if (!FISH_FEAST_HOMEPAGE) return;
    setHoliday(Date.now() < HOLIDAY_LOOK_UNTIL);
    try {
      const cached = JSON.parse(window.sessionStorage.getItem(CACHE_KEY) || "null");
      if (cached && Date.now() - cached.at < CACHE_MS && Number.isInteger(cached.left)) {
        setLeft(cached.left);
        return;
      }
    } catch {}
    let cancelled = false;
    fetch(AVAIL)
      .then((res) => res.json())
      .then((data) => {
        if (cancelled || !data || !data.ok || !data.result || !Array.isArray(data.result.blockedDates)) return;
        const open = countOpen(data.result.blockedDates);
        setLeft(open);
        try {
          window.sessionStorage.setItem(CACHE_KEY, JSON.stringify({ left: open, at: Date.now() }));
        } catch {}
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep the same number anywhere else the page shows it.
  useEffect(() => {
    document.querySelectorAll("[data-ff-weekends-left]").forEach((el) => {
      el.textContent = String(left);
    });
  }, [left, path]);

  if (!show || left < 1) return null;

  return (
    <Link className={holiday ? "se-ffb se-ffb--holiday" : "se-ffb"} href={FISH_FEAST_PATH}>
      <span className="se-ffb__hook">
        {holiday && <Snowflake />}
        Book 3 nights, get your 4th free
      </span>
      <span className="se-ffb__what">Family Ice Fish &amp; Feast Winter Getaway</span>
      <span className="se-ffb__left">
        {left} of {TOTAL} weekends left
      </span>
      <span className="se-ffb__go">Pick your weekend</span>
    </Link>
  );
}
