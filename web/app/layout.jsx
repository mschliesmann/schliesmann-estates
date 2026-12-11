import { Poppins, Inter } from "next/font/google";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import MetaPixel from "@/components/MetaPixel";
import FishFeastBanner from "@/components/FishFeastBanner";
import "./globals.css";
import "@/components/nav.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: "500",
  variable: "--font-heading",
  display: "swap"
});

const inter = Inter({
  subsets: ["latin"],
  weight: "300",
  variable: "--font-body",
  display: "swap"
});

const SITE_DESCRIPTION =
  "A four-season Northwoods lake house for 16+ guests in Birchwood, Wisconsin. Winter ice fishing weekends, summers on the lake and fall colors on the trails.";

export const metadata = {
  metadataBase: new URL("https://schliesmannestates.com"),
  title: "Birchwood WI Luxury Lake House Rental | Schliesmann Estates",
  description: SITE_DESCRIPTION,
  applicationName: "Schliesmann Estates",
  openGraph: {
    type: "website",
    siteName: "Schliesmann Estates",
    locale: "en_US",
    url: "/",
    title: "Birchwood WI Luxury Lake House Rental | Schliesmann Estates",
    description: SITE_DESCRIPTION,
    images: [
      {
        url: "/images/og-default.jpg",
        width: 1200,
        height: 630,
        alt: "Nick Lake Lodge at Schliesmann Estates in Birchwood, Wisconsin"
      }
    ]
  },
  twitter: {
    card: "summary_large_image",
    title: "Birchwood WI Luxury Lake House Rental | Schliesmann Estates",
    description: SITE_DESCRIPTION,
    images: ["/images/og-default.jpg"]
  },
  robots: { index: true, follow: true }
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${poppins.variable} ${inter.variable}`}>
      <body>
        <MetaPixel />
        <Nav />
        <main>
          {/* Winter 2027 Ice Fish & Feast banner. It picks its own pages (see the component). */}
          <FishFeastBanner />
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
