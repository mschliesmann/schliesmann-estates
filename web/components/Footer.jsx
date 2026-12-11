import Link from "next/link";
import Script from "next/script";
import NewsletterForm from "@/components/NewsletterForm";
import "./footer.css";

/**
 * Site footer — rebuilt to match the live Squarespace footer:
 * a newsletter signup band over a brand / quick-links / contact row.
 * Newsletter posts to /api/newsletter (Resend Audience).
 */
const ICON_URL =
  "/images/brand/schliesmann-estates-icon-green-15.png";

const YEAR = new Date().getFullYear();

export default function Footer() {
  return (
    <footer className="se-footer">
      {/* Newsletter band */}
      <section className="se-footer__newsletter" aria-label="Newsletter signup">
        <h2 className="se-footer__nl-title">Stay in the loop</h2>
        <p className="se-footer__nl-desc">
          Subscribe to the Schliesmann Estates newsletter. Stay up to date on property
          updates, upcoming seasonal packages, calendar availability, and early access to
          new experiences.
        </p>
        <NewsletterForm />
      </section>

      {/* Brand / links / contact */}
      <div className="se-footer__main">
        <div className="se-footer__brand">
          <div className="se-footer__brand-row">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="se-footer__icon" src={ICON_URL} alt="" aria-hidden="true" width="38" height="38" />
            <div>
              <div className="se-footer__name">Schliesmann Estates</div>
              <div className="se-footer__tag">Vacation Reimagined.</div>
            </div>
          </div>
          <p className="se-footer__meta">
            Birchwood, Wisconsin &middot; Est. 1927
          </p>
          {/* Elfsight All-in-One Reviews | Footer */}
          <div className="se-footer__reviews">
            <div className="elfsight-app-be566b85-229f-47b5-9e7b-76c1d8597878" data-elfsight-app-lazy></div>
          </div>
        </div>

        <nav className="se-footer__col" aria-label="Footer">
          <p className="se-footer__col-title">Explore</p>
          <div className="se-footer__links">
            <Link href="/about-us">About Us</Link>
            <Link href="/contact-us">Contact Us</Link>
            <Link href="/faq">FAQ</Link>
            <Link href="/select-season">Book Your Stay</Link>
            <Link href="/newsletter">Newsletter</Link>
            <Link href="/privacy-policy">Privacy Policy</Link>
            <Link href="/terms-conditions">Terms &amp; Conditions</Link>
          </div>
        </nav>

        <div className="se-footer__col">
          <p className="se-footer__col-title">Get in Touch</p>
          <div className="se-footer__contact">
            <a href="mailto:support@schliesmannestates.com">support@schliesmannestates.com</a>
            <a href="tel:+17156002447">(715) 600-2447</a>
            <div className="se-footer__social">
              <a
                href="https://www.instagram.com/schliesmannestates"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Schliesmann Estates on Instagram"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                </svg>
              </a>
              <a
                href="https://www.facebook.com/schliesmannestates"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Schliesmann Estates on Facebook"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.78-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.44 2.89h-2.34v6.99A10 10 0 0 0 22 12z" />
                </svg>
              </a>
            </div>
          </div>
        </div>
      </div>

      <div className="se-footer__bottom">
        <span>&copy; {YEAR} Schliesmann Estates. All rights reserved.</span>
        <span>Birchwood, Wisconsin</span>
      </div>

      {/* Elfsight platform loader — powers the reviews widget above (loads once site-wide) */}
      <Script src="https://elfsightcdn.com/platform.js" strategy="afterInteractive" />
    </footer>
  );
}
