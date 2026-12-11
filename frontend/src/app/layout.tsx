import type { Metadata, Viewport } from "next";
import { Fraunces, Noto_Sans_Kannada, Plus_Jakarta_Sans } from "next/font/google";

import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { env } from "@/config/env";
import { BRANDING } from "@/constants/branding";
import { AuthProvider } from "@/hooks/use-auth";
import { LocaleProvider } from "@/hooks/use-locale";
import { ToastProvider } from "@/hooks/use-toast";

import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
});

const notoSansKannada = Noto_Sans_Kannada({
  subsets: ["kannada"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-kannada",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(env.appUrl),
  title: {
    default: `${BRANDING.name} (${BRANDING.kannadaName}) — ${BRANDING.fullTitle}`,
    template: `%s | ${BRANDING.name}`,
  },
  description: `${BRANDING.tagline} ${BRANDING.fullTitle} for ${BRANDING.regionScope}.`,
  applicationName: BRANDING.name,
  keywords: [
    "OoruNodi",
    "Karnataka tourism",
    "local tourism portal",
    "smart tourism",
    "homestays Karnataka",
    "heritage Karnataka",
  ],
  icons: {
    icon: [
      { url: "/icons/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: BRANDING.palette.primaryForestGreen,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${fraunces.variable} ${notoSansKannada.variable}`}
    >
      <body className="min-h-screen bg-cream text-ink antialiased">
        <LocaleProvider>
          <AuthProvider>
            <ToastProvider>
              <TooltipProvider delayDuration={200}>
                {children}
                <Toaster />
              </TooltipProvider>
            </ToastProvider>
          </AuthProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
