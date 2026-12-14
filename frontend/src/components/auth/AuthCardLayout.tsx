import Link from "next/link";
import { AlertTriangle, ArrowLeft } from "lucide-react";

import { OoruNodiBrand } from "@/components/branding/OoruNodiBrand";
import { Container } from "@/components/common/Container";
import { env } from "@/config/env";
import { cn } from "@/lib/utils";

export interface AuthCardLayoutProps {
  title: string;
  subtitle: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
  maxWidth?: "md" | "lg";
}

export function AuthCardLayout({
  title,
  subtitle,
  badge,
  children,
  maxWidth = "md",
}: AuthCardLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#F8FAF9] py-6 sm:py-10">
      <Container size="narrow" className="flex flex-col items-center">
        <div className="flex w-full items-center justify-between gap-3">
          <OoruNodiBrand size="md" showTagline />
          <Link
            href="/"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#172B24] transition-colors hover:bg-slate-50"
          >
            <ArrowLeft className="size-3.5" />
            Home
          </Link>
        </div>

        <div
          className={cn(
            "mt-6 w-full rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm sm:mt-8 sm:p-8",
            maxWidth === "lg" ? "max-w-xl" : "max-w-md"
          )}
        >
          {badge && <div className="mb-3">{badge}</div>}
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#172B24] sm:text-[28px]">
            {title}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#64748B]">{subtitle}</p>

          {!env.supabaseConfigured && (
            <div
              role="status"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-gold/50 bg-gold/12 p-3.5 text-xs text-ink"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#946c00]" />
              <div>
                <p className="font-semibold">Authentication service temporarily unavailable</p>
                <p className="mt-0.5 text-secondary-ink">
                  Account sign-in and registration are currently unavailable. Please refresh the page
                  or try again shortly.
                </p>
              </div>
            </div>
          )}

          <div className="mt-6">{children}</div>
        </div>
      </Container>

      <Container size="narrow" className="mt-8 text-center text-xs text-secondary-ink">
        OoruNodi — Smart Local Tourism Business Portal · Karnataka, India
      </Container>
    </div>
  );
}
