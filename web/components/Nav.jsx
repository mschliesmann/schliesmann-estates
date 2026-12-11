"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ICON_URL =
  "/images/brand/schliesmann-estates-icon-white.png";

function Chevron() {
  return (
    <svg
      className="se-nav__chevron"
      viewBox="0 0 10 6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <path d="M1 1l4 4 4-4" />
    </svg>
  );
}

const EXPERIENCES = [
  { href: "/private-chef-experience", label: "Private Chef Experience" },
  { href: "/utv-adventure", label: "Family UTV Experience" },
  { href: "/family-photography", label: "Professional Family Photography" },
  { href: "/grocery-stock", label: "Pre-Arrival Grocery Stock" },
  { href: "/golf-packages", label: "Local Golf Packages" }
];

const ABOUT = [
  { href: "/about-us", label: "About Us" },
  { href: "/contact-us", label: "Contact Us" },
  { href: "/reviews", label: "Reviews" },
  { href: "/newsletter", label: "Newsletter" }
];

export default function Nav() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [expOpen, setExpOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const pathname = usePathname();

  // Close the drawer on any route change
  useEffect(() => {
    setDrawerOpen(false);
    setExpOpen(false);
    setAboutOpen(false);
  }, [pathname]);

  // Lock body scroll while drawer is open
  useEffect(() => {
    document.body.classList.toggle("se-nav-open", drawerOpen);
    return () => document.body.classList.remove("se-nav-open");
  }, [drawerOpen]);

  return (
    <nav className="se-nav" role="navigation" aria-label="Main navigation">
      <div className="se-nav__inner">
        <Link href="/" className="se-nav__logo" aria-label="Schliesmann Estates home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="se-nav__logo-icon"
            src={ICON_URL}
            alt=""
            aria-hidden="true"
            width="36"
            height="36"
          />
          <div className="se-nav__logo-text">
            <span className="se-nav__logo-name">Schliesmann Estates</span>
            <span className="se-nav__logo-sub">
              Birchwood, WI &nbsp;&middot;&nbsp; Est. 1927
            </span>
          </div>
        </Link>

        {/* Desktop center links */}
        <ul className="se-nav__links" role="list">
          <li>
            <Link href="/">Home</Link>
          </li>
          <li>
            <Link href="/nick-lake-lodge">Nick Lake Lodge</Link>
          </li>
          <li>
            <button className="se-nav__dropdown-trigger" aria-haspopup="true" aria-expanded="false">
              Experiences
              <Chevron />
            </button>
            <ul className="se-nav__dropdown" role="menu">
              {EXPERIENCES.map(item => (
                <li role="none" key={item.href}>
                  <Link href={item.href} role="menuitem">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </li>
          <li>
            <button className="se-nav__dropdown-trigger" aria-haspopup="true" aria-expanded="false">
              About Us
              <Chevron />
            </button>
            <ul className="se-nav__dropdown" role="menu">
              {ABOUT.map(item => (
                <li role="none" key={item.href}>
                  <Link href={item.href} role="menuitem">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        </ul>

        {/* Book button */}
        {/* On the Ice Fish & Feast pages the header button goes to the weekend picker,
            which is its own page (/fish-and-feast/weekends) */}
        <div className="se-nav__book">
          {pathname && pathname.startsWith("/fish-and-feast") ? (
            <Link href="/fish-and-feast/weekends">Pick Your Weekend</Link>
          ) : (
            <Link href="/select-season">Book Your Stay</Link>
          )}
        </div>

        {/* Hamburger */}
        <button
          className={`se-nav__hamburger${drawerOpen ? " open" : ""}`}
          aria-label={drawerOpen ? "Close menu" : "Open menu"}
          aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen(open => !open)}
        >
          <span></span>
          <span></span>
          <span></span>
        </button>
      </div>

      {/* Mobile drawer */}
      <div
        className={`se-nav__mobile${drawerOpen ? " open" : ""}`}
        aria-hidden={!drawerOpen}
      >
        <Link href="/">Home</Link>
        <Link href="/nick-lake-lodge">Nick Lake Lodge</Link>

        <button
          className={`se-nav__mob-trigger${expOpen ? " open" : ""}`}
          aria-expanded={expOpen}
          onClick={() => { setAboutOpen(false); setExpOpen(open => !open); }}
        >
          Experiences
          <Chevron />
        </button>
        <div className={`se-nav__mob-sub${expOpen ? " open" : ""}`} aria-hidden={!expOpen}>
          {EXPERIENCES.map(item => (
            <Link href={item.href} key={item.href}>
              {item.label}
            </Link>
          ))}
        </div>

        <button
          className={`se-nav__mob-trigger${aboutOpen ? " open" : ""}`}
          aria-expanded={aboutOpen}
          onClick={() => { setExpOpen(false); setAboutOpen(open => !open); }}
        >
          About Us
          <Chevron />
        </button>
        <div className={`se-nav__mob-sub${aboutOpen ? " open" : ""}`} aria-hidden={!aboutOpen}>
          {ABOUT.map(item => (
            <Link href={item.href} key={item.href}>
              {item.label}
            </Link>
          ))}
        </div>

        <Link href="/select-season" className="se-nav__mob-book">
          Book Your Stay
        </Link>
      </div>
    </nav>
  );
}
