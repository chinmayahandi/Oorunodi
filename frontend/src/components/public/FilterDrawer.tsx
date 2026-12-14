"use client";

import React, { useState } from "react";
import Link from "next/link";
import { SlidersHorizontal, X } from "lucide-react";

import { Button } from "@/components/ui/button";

export interface FilterDrawerProps {
  action: string;
  resetHref: string;
  activeFilterCount?: number;
  children: React.ReactNode;
}

export function FilterDrawer({
  action,
  resetHref,
  activeFilterCount = 0,
  children,
}: FilterDrawerProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <>
      {/* Desktop Inline Filter Strip */}
      <form
        method="GET"
        action={action}
        className="hidden rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs md:grid md:grid-cols-12 md:items-center md:gap-3"
      >
        {children}
        <div className="flex gap-2 md:col-span-2">
          <Button type="submit" variant="primary" size="md" className="flex-1">
            Apply
          </Button>
          {activeFilterCount > 0 && (
            <Button variant="ghost" size="md" asChild>
              <Link href={resetHref}>Reset</Link>
            </Button>
          )}
        </div>
      </form>

      {/* Mobile Compact Filter Trigger + Bottom Sheet Drawer */}
      <div className="flex items-center justify-between gap-2 md:hidden">
        <Button
          type="button"
          variant="outline"
          size="md"
          onClick={() => setDrawerOpen(true)}
          className="flex-1 justify-between bg-white"
        >
          <span className="inline-flex items-center gap-2">
            <SlidersHorizontal className="size-4 text-[#126B45]" />
            <span>Search &amp; Filters</span>
          </span>
          {activeFilterCount > 0 && (
            <span className="inline-flex size-5 items-center justify-center rounded-full bg-[#126B45] text-[11px] font-bold text-white">
              {activeFilterCount}
            </span>
          )}
        </Button>

        {activeFilterCount > 0 && (
          <Button variant="ghost" size="md" asChild>
            <Link href={resetHref}>Reset</Link>
          </Button>
        )}
      </div>

      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filter options"
          className="fixed inset-0 z-50 flex items-end bg-slate-950/45 backdrop-blur-[1px] md:hidden"
        >
          <div
            className="fixed inset-0"
            aria-hidden="true"
            onClick={() => setDrawerOpen(false)}
          />
          <form
            method="GET"
            action={action}
            className="relative z-10 max-h-[85vh] w-full overflow-y-auto rounded-t-3xl border-t border-[#E2E8F0] bg-white p-5 pb-8 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-semibold text-[#172B24]">Search &amp; Filters</h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close filters"
                className="inline-flex size-9 cursor-pointer items-center justify-center rounded-lg text-[#64748B] hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3">{children}</div>

            <div className="mt-5 flex gap-2 border-t border-slate-100 pt-4">
              {activeFilterCount > 0 && (
                <Button variant="outline" size="md" asChild className="flex-1">
                  <Link href={resetHref} onClick={() => setDrawerOpen(false)}>
                    Reset
                  </Link>
                </Button>
              )}
              <Button type="submit" variant="primary" size="md" className="flex-1">
                Apply Filters
              </Button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
