import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import type { ReactNode } from "react";
import { DesignArrives } from "@/design/arrive";
import { Arrive } from "@/kit/Arrive";
import { LanguageRuntime } from "./language";
import { metaOf, site } from "./meta";
import { Shell } from "./shell";
import "./globals.css";

// One family for everything. Its width axis goes from 62 to 125: narrow and
// heavy for what is printed on board, normal for what is read. The stand-in
// that Next.js would add is Arial, which has one weight there and would take the
// Cyrillic and Arabic letters away from the better fonts behind it.
const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], display: "swap", variable: "--font-archivo", adjustFontFallback: false });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  ...metaOf("/"),
  applicationName: site.name,
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml", sizes: "any" }], apple: "/icons/apple.png" },
};
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#cfa173" },
    { media: "(prefers-color-scheme: dark)", color: "#2b1a0f" },
  ],
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={archivo.variable} suppressHydrationWarning>
      <head>
        <DesignArrives here="new" />
      </head>
      <body>
        <Arrive />
        <Shell>{children}</Shell>
        <LanguageRuntime />
      </body>
    </html>
  );
}
