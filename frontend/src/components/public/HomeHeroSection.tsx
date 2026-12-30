"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

import { Container } from "@/components/common/Container";
import { getSearchSuggestions } from "@/services/public.service";
import type { PublicSearchSuggestion } from "@/types/public";

export function HomeHeroSection() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<PublicSearchSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setOpen(false);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      getSearchSuggestions(trimmed, controller.signal)
        .then((items) => {
          if (!controller.signal.aborted) {
            setSuggestions(items);
            setOpen(items.length > 0);
          }
        })
        .catch(() => undefined);
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setOpen(false);
    const trimmed = query.trim();
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/explore");
  };

  return (
    <section aria-label="Search destinations and experiences" className="pt-4 sm:pt-6">
      <Container size="wide">
        <div ref={boxRef} className="relative">
          <form onSubmit={handleSubmit} role="search" className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-[#49574F]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onFocus={() => suggestions.length > 0 && setOpen(true)}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setOpen(false);
              }}
              placeholder="Where do you want to go?"
              aria-label="Where do you want to go?"
              className="h-12 w-full rounded-2xl border border-[#D5CFC3] bg-white pr-4 pl-11 text-[15px] text-[#172B24] shadow-[0_1px_4px_rgba(23,43,36,0.04)] placeholder:text-[#5F6F66] transition-colors focus:border-[#0E5B37] focus:outline-none sm:h-[52px] sm:rounded-full sm:pl-12"
            />
          </form>

          {open && suggestions.length > 0 && (
            <ul
              role="listbox"
              aria-label="Destination and experience suggestions"
              className="oon-fade-up absolute top-full right-0 left-0 z-30 mt-2 max-h-72 overflow-y-auto rounded-2xl border border-[#E7E2D8] bg-white p-1.5 shadow-xl"
            >
              {suggestions.map((item, idx) => (
                <li key={`${item.href}-${idx}`}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left transition-colors hover:bg-[#FAF7F0]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#172B24]">{item.label}</p>
                      {item.subtitle && (
                        <p className="truncate text-xs text-[#5F6F66]">{item.subtitle}</p>
                      )}
                    </div>
                    <span className="shrink-0 rounded-md bg-[#EEF5F1] px-2 py-0.5 text-[10px] font-semibold text-[#0E5B37] uppercase">
                      {item.entity_type}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Container>
    </section>
  );
}
