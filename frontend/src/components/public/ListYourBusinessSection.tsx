"use client";

import Link from "next/link";
import { ArrowRight, BadgeCheck, Store } from "lucide-react";

import { Container } from "@/components/common/Container";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";

export function ListYourBusinessSection() {
  const { status, profile } = useAuth();
  const isBusinessOwner =
    status === "authenticated" && Boolean(profile?.roles.includes("business_owner"));

  return (
    <section aria-labelledby="home-business-cta" className="pb-10 sm:pb-14">
      <Container size="wide">
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#0E5B37]/20 bg-[#064E3B] p-6 text-white shadow-[0_8px_24px_rgba(6,78,59,0.14)] sm:flex-row sm:items-center sm:gap-6 sm:p-8">
          <div className="max-w-2xl space-y-1.5">
            <span className="inline-block text-[11px] font-semibold tracking-wider text-[#F2B418] uppercase">
              Partner with OoruNodi
            </span>
            <h2 id="home-business-cta" className="font-brand-serif text-xl font-bold sm:text-2xl">
              {isBusinessOwner
                ? "Manage your verified Karnataka business"
                : "List your local Karnataka tourism business"}
            </h2>
            <p className="text-sm leading-relaxed text-white/85">
              {isBusinessOwner
                ? "Access your Business Portal to update services, pricing, availability, and confirmed guest bookings."
                : "Register homestays, tourist guides, cultural performances, local cuisine, handicrafts, or rural experiences for verified discovery."}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2.5">
            {isBusinessOwner ? (
              <Button variant="gold" size="md" asChild>
                <Link href="/business">
                  <Store className="size-4" />
                  Open Business Portal
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            ) : (
              <Button variant="gold" size="md" asChild>
                <Link href="/register/business">
                  <BadgeCheck className="size-4" />
                  List Your Business
                </Link>
              </Button>
            )}
          </div>
        </div>
      </Container>
    </section>
  );
}
