import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants.js";

function verifyBuildEnvironment(phase: string): void {
  if (phase !== PHASE_PRODUCTION_BUILD) {
    return;
  }

  const requiredChecks = [
    ["NEXT_PUBLIC_APP_URL", Boolean((process.env.NEXT_PUBLIC_APP_URL ?? "").trim())],
    ["NEXT_PUBLIC_API_URL", Boolean((process.env.NEXT_PUBLIC_API_URL ?? "").trim())],
    ["NEXT_PUBLIC_SUPABASE_URL", Boolean((process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim())],
    [
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      Boolean(
        (
          process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
          ""
        ).trim()
      ),
    ],
    [
      "NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME",
      Boolean((process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ?? "").trim()),
    ],
  ] as const;

  const summary = requiredChecks
    .map(([name, ok]) => `${name}=${ok ? "SET" : "MISSING"}`)
    .join(", ");
  console.info(`[OoruNodi build] Env check (${process.env.VERCEL === "1" ? "vercel" : "local"}): ${summary}`);

  if (process.env.VERCEL === "1") {
    const missingAuthVars = requiredChecks
      .filter(
        ([name, ok]) =>
          !ok &&
          (name === "NEXT_PUBLIC_SUPABASE_URL" ||
            name === "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY")
      )
      .map(([name]) => name);

    if (missingAuthVars.length > 0) {
      const prefixHint =
        process.env.SUPABASE_URL || process.env.SUPABASE_PUBLISHABLE_KEY
          ? " Detected SUPABASE_* without the required NEXT_PUBLIC_ prefix; browser code requires NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY."
          : "";
      throw new Error(
        `[OoruNodi build] Missing required Vercel build-time environment variable(s): ${missingAuthVars.join(", ")}.${prefixHint}`
      );
    }
  }
}

export default function buildNextConfig(phase: string): NextConfig {
  verifyBuildEnvironment(phase);

  return {
    reactStrictMode: true,
    poweredByHeader: false,
    compress: true,
    experimental: {
      optimizePackageImports: ["lucide-react"],
    },
    images: {
      unoptimized: false,
      formats: ["image/avif", "image/webp"],
      minimumCacheTTL: 86400,
      remotePatterns: [
        {
          protocol: "https",
          hostname: "res.cloudinary.com",
        },
      ],
    },
  };
}
