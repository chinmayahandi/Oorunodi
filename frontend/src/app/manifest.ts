import type { MetadataRoute } from "next";

import { BRANDING } from "@/constants/branding";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${BRANDING.name} — ${BRANDING.fullTitle}`,
    short_name: BRANDING.name,
    description: `${BRANDING.tagline} Smart Local Tourism Business Portal for Karnataka, India.`,
    start_url: "/",
    display: "standalone",
    background_color: BRANDING.palette.warmCreamBackground,
    theme_color: BRANDING.palette.primaryForestGreen,
    icons: [
      {
        src: "/icons/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
