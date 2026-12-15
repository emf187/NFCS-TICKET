import type { Metadata, Viewport } from "next";
import "@fontsource/anton/400.css";
import "@fontsource/cormorant-garamond/400.css";
import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/cormorant-garamond/400-italic.css";
import "@fontsource-variable/manrope";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./globals.css";
import { env } from "@/lib/env";

export const metadata: Metadata = {
  metadataBase: new URL(env.appUrl),
  title: {
    default: "ART FIESTA AT 10 — The night will remember.",
    template: "%s — ART FIESTA AT 10",
  },
  description:
    "Ten years of art, sound and performance, staged after dark. One night. One main play: OFUGAGA.",
  applicationName: "ART FIESTA AT 10",
  keywords: [
    "ART FIESTA AT 10",
    "OFUGAGA",
    "NFCS Art Group",
    "theatre tickets",
    "stage play tickets",
    "art festival",
    "art fiesta tickets",
  ],
  authors: [{ name: "NFCS Art Group" }],
  openGraph: {
    type: "website",
    locale: "en_NG",
    url: env.appUrl,
    siteName: "ART FIESTA AT 10",
    title: "ART FIESTA AT 10 — The night will remember.",
    description:
      "One night. Ten years of art, sound and performance. The main play: OFUGAGA.",
    images: [
      {
        url: "/media/og.jpg",
        width: 1200,
        height: 630,
        alt: "ART FIESTA AT 10. The main play: OFUGAGA.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "ART FIESTA AT 10 — The night will remember.",
    description: "One night. Ten years of art, sound and performance. The main play: OFUGAGA.",
    images: ["/media/og.jpg"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
  alternates: { canonical: "/" },
};

export const viewport: Viewport = {
  themeColor: "#080808",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
