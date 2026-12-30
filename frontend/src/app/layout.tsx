import type { Metadata, Viewport } from "next";

import { GlobalErrorBoundary } from "@/components/common/GlobalErrorBoundary";
import { OfflineBanner } from "@/components/common/OfflineBanner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { env } from "@/config/env";
import { BRANDING } from "@/constants/branding";
import { AuthProvider } from "@/hooks/use-auth";
import { ToastProvider } from "@/hooks/use-toast";

import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(env.appUrl),
  title: {
    default: `${BRANDING.name} — ${BRANDING.fullTitle}`,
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
    <html lang="en">
      <body className="min-h-screen bg-[#FAF7F0] text-[#172B24] antialiased">
        <AuthProvider>
          <ToastProvider>
            <TooltipProvider delayDuration={200}>
              <GlobalErrorBoundary>
                <OfflineBanner />
                {children}
                <Toaster />
              </GlobalErrorBoundary>
            </TooltipProvider>
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
