"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck, X } from "lucide-react";

import { Button } from "@/components/ui/button";

const STORAGE_KEY = "oorunodi_community_testing_ack_v1";

export function CommunityTestingModal() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(STORAGE_KEY) !== "1") {
        setOpen(true);
      }
    } catch {
      setOpen(false);
    }
  }, []);

  const dismiss = () => {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // ignore storage restrictions
    }
    setOpen(false);
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="community-testing-title"
      className="oon-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[1px]"
    >
      <div className="oon-fade-up w-full max-w-md rounded-2xl border border-[#E7E2D8] bg-[#FAF7F0] p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#0E5B37]/10 text-[#0E5B37]">
              <ShieldCheck className="size-5" />
            </span>
            <h2
              id="community-testing-title"
              className="font-brand-serif text-lg font-bold text-[#0F4C2E]"
            >
              Community Testing Preview
            </h2>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close notice"
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-[#5F6F66] hover:bg-black/5"
          >
            <X className="size-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[#38463E]">
          Welcome to OoruNodi, a Karnataka local tourism marketplace developed for community testing
          and academic evaluation. Listings use verified portal workflows and Cashfree Sandbox
          test mode — no live financial charges are processed.
        </p>

        <div className="mt-5 flex justify-end">
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={dismiss}
            className="w-full rounded-xl bg-[#0E5B37] hover:bg-[#064E3B] sm:w-auto"
          >
            Continue to OoruNodi
          </Button>
        </div>
      </div>
    </div>
  );
}
