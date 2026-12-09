import type { Metadata, Viewport } from "next";
import { Bebas_Neue, Fraunces, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  preload: false,
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

const bebasNeue = Bebas_Neue({
  variable: "--font-condensed",
  subsets: ["latin"],
  weight: "400",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Counter",
  description:
    "Explore the Counter digital video menu with interactive video previews and customisations.",
  applicationName: "Counter",
  icons: {
    icon: [
      { url: "/brand/counter-mark-32.png", sizes: "32x32", type: "image/png" },
      { url: "/brand/counter-mark-64.png", sizes: "64x64", type: "image/png" },
      { url: "/brand/counter-mark-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [
      { url: "/brand/counter-mark-180.png", sizes: "180x180", type: "image/png" },
    ],
    shortcut: ["/brand/counter-mark-32.png"],
  },
  manifest: "/site.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable} ${bebasNeue.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background text-neutral-900">
        {children}
      </body>
    </html>
  );
}
