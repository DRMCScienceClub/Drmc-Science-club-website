import type { Metadata } from "next";
import { siteConfig } from "@/lib/site";
import { ThemeScript } from "@/components/theme/theme-script";
import { JsonLd } from "@/components/seo/json-ld";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: "DRMC Science Club",
    template: "%s | DRMC Science Club",
  },
  description:
    "The official digital home of DRMC Science Club—nurturing curiosity, scientific thinking, and student innovation at Dhaka Residential Model College.",
  applicationName: "DRMC Science Club",
  keywords: [
    "DRMC Science Club",
    "Dhaka Residential Model College",
    "science club Bangladesh",
    "student science festival",
    "DRMC",
  ],
  authors: [{ name: "DRMC Science Club" }],
  creator: "DRMC Science Club",
  openGraph: {
    type: "website",
    url: siteConfig.url,
    locale: "en_BD",
    siteName: "DRMC Science Club",
    title: "DRMC Science Club",
    description:
      "Curiosity into discovery—explore the activities, festivals, publications, and people of DRMC Science Club.",
    images: [{ url: "/images/brand/drmc-science-club-logo.png", alt: "DRMC Science Club logo" }],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/images/brand/drmc-science-club-logo.png"],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head><ThemeScript /></head>
      <body>
        <JsonLd data={{
          "@context": "https://schema.org",
          "@type": "Organization",
          "@id": `${siteConfig.url}/#organization`,
          name: siteConfig.name,
          url: siteConfig.url,
          logo: new URL("/images/brand/drmc-science-club-logo.png", siteConfig.url).toString(),
          parentOrganization: { "@type": "EducationalOrganization", name: siteConfig.college },
        }} />
        <JsonLd data={{
          "@context": "https://schema.org",
          "@type": "WebSite",
          "@id": `${siteConfig.url}/#website`,
          name: siteConfig.name,
          url: siteConfig.url,
          publisher: { "@id": `${siteConfig.url}/#organization` },
        }} />
        {children}
      </body>
    </html>
  );
}
