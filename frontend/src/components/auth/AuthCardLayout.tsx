import Link from "next/link";
import { AlertTriangle, ArrowLeft } from "lucide-react";

import { OoruNodiBrand } from "@/components/branding/OoruNodiBrand";
import { Container } from "@/components/common/Container";
import { env } from "@/config/env";
import { cn } from "@/lib/utils";

export interface AuthCardLayoutProps {
  title: string;
  titleKn?: string;
  subtitle: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
  maxWidth?: "md" | "lg";
}

export function AuthCardLayout({
  title,
  titleKn,
  subtitle,
  badge,
  children,
  maxWidth = "md",
}: AuthCardLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col justify-between bg-cream py-8 sm:py-12">
      <Container size="narrow" className="flex flex-col items-center">
        <div className="flex w-full items-center justify-between gap-3">
          <OoruNodiBrand size="md" showKannada showTagline />
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-white px-3 py-2 text-xs font-semibold text-ink transition-colors hover:bg-secondary"
          >
            <ArrowLeft className="size-3.5" />
            Portal Home
          </Link>
        </div>

        <div
          className={cn(
            "mt-8 w-full rounded-3xl border border-border bg-white p-6 sm:p-8 ooru-card-elevated",
            maxWidth === "lg" ? "max-w-xl" : "max-w-md"
          )}
        >
          {badge && <div className="mb-3">{badge}</div>}
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-[28px]">
            {title}
          </h1>
          {titleKn && (
            <p lang="kn" className="font-kannada mt-1 text-sm font-semibold text-forest">
              {titleKn}
            </p>
          )}
          <p className="mt-1.5 text-sm leading-relaxed text-secondary-ink">{subtitle}</p>

          {!env.supabaseConfigured && (
            <div
              role="status"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-gold/50 bg-gold/12 p-3.5 text-xs text-ink"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#946c00]" />
              <div>
                <p className="font-semibold">Supabase client credentials not configured yet</p>
                <p className="mt-0.5 text-secondary-ink">
                  Set <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                  <code className="font-mono">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> in{" "}
                  <code className="font-mono">frontend/.env.local</code> to activate live sign-in
                  and registration.
                </p>
              </div>
            </div>
          )}

          <div className="mt-6">{children}</div>
        </div>
      </Container>

      <Container size="narrow" className="mt-8 text-center text-xs text-secondary-ink">
        OoruNodi (ಊರು ನೋಡಿ) — Smart Local Tourism Business Portal · Karnataka, India
      </Container>
    </div>
  );
}
