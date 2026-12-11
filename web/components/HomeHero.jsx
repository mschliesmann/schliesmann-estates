"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { preload } from "react-dom";
import "./home-hero.css";

/**
 * Homepage hero — full-bleed background video with a centered CTA.
 * Self-hosted MP4s in /videos (no video CDN). Current cut, 2026-11-22:
 * fall aerial of the lodge in morning mist, crossfading into the sunset
 * pull-back, 27 seconds, no audio track, encoded from the 5.1K drone
 * originals. The poster is the video's first frame, so it shows instantly
 * and hands off to the video without a jump. To swap the hero, add new
 * files under new names (browsers cache the old ones) and update the three
 * paths below.
 *
 * Mobile autoplay note: React does not reliably reflect the `muted` prop
 * to the DOM `muted` property, and iOS/Android block autoplay of any
 * video they consider unmuted — which left the hero frozen on the poster.
 * We set muted imperatively, call play() on mount, and fall back to a
 * one-time tap handler for iOS Low Power Mode (which blocks autoplay
 * regardless of mute state).
 */
export default function HomeHero() {
  // Fetch the poster first, at high priority, so the hero is never an empty
  // dark box while the video buffers.
  preload("/images/hero-poster-fall-2026.jpg", { as: "image", fetchPriority: "high" });
  const videoRef = useRef(null);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;

    v.muted = true;
    v.setAttribute("muted", "");

    const tryPlay = () => {
      const p = v.play();
      if (p && typeof p.catch === "function") p.catch(() => {});
    };

    tryPlay();

    const onInteract = () => tryPlay();
    document.addEventListener("touchstart", onInteract, { once: true, passive: true });

    return () => document.removeEventListener("touchstart", onInteract);
  }, []);

  return (
    <section className="se-hero" aria-label="Schliesmann Estates">
      <video
        ref={videoRef}
        className="se-hero__video"
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        poster="/images/hero-poster-fall-2026.jpg"
      >
        {/* The browser picks the first source whose media query matches when
            the page loads. Phones held upright get a tall cut (608 x 810,
            about 3 MB): the middle of the 1080p frame, which is the only part
            a phone shows anyway, so it loads in about half the time and is
            sharper than the old 720p file. Small screens on their side get
            the 720p cut (about 5 MB); everything else the 1080p cut (14 MB). */}
        <source src="/videos/hero-fall-2026-phone.mp4" type="video/mp4" media="(max-width: 767px) and (orientation: portrait)" />
        <source src="/videos/hero-fall-2026-mobile.mp4" type="video/mp4" media="(max-width: 767px)" />
        <source src="/videos/hero-fall-2026.mp4" type="video/mp4" />
      </video>
      <div className="se-hero__overlay">
        {/* One front door: the season picker. Its Winter card leads to the
            Ice Fish & Feast page (see frontend select-season). */}
        <Link href="/select-season" className="se-hero__cta">
          Book Your Stay
        </Link>
      </div>
    </section>
  );
}
