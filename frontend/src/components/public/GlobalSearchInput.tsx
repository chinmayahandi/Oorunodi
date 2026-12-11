"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";

import { useLocale } from "@/hooks/use-locale";
import { pickLocalizedText } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { getSearchSuggestions } from "@/services/public.service";
import type { PublicSearchSuggestion } from "@/types/public";

export interface GlobalSearchInputProps {
  initialQuery?: string;
  placeholder?: string;
  onNavigate?: () => void;
  className?: string;
}

export function GlobalSearchInput({
  initialQuery = "",
  placeholder,
  onNavigate,
  className,
}: GlobalSearchInputProps) {
  const router = useRouter();
  const { locale } = useLocale();
  const [query, setQuery] = useState(initialQuery);
  const [suggestions, setSuggestions] = useState<PublicSearchSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      getSearchSuggestions(trimmed, controller.signal).then((items) => {
        if (!controller.signal.aborted) {
          setSuggestions(items);
          setOpen(items.length > 0);
        }
      });
    }, 240);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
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
    onNavigate?.();
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search");
  };

  return (
    <div ref={containerRef} className={cn("relative w-full", className)}>
      <form onSubmit={handleSubmit} role="search" className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-ink"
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
          placeholder={
            placeholder ??
            (locale === "kn"
              ? "ಜಿಲ್ಲೆಗಳು, ತಾಣಗಳು ಅಥವಾ ಸೇವೆಗಳನ್ನು ಹುಡುಕಿ..."
              : "Search districts, places, services...")
          }
          aria-label="Search Karnataka tourism"
          className="flex h-9 w-full rounded-xl border border-input bg-white py-1.5 pr-8 pl-9 text-xs text-ink placeholder:text-secondary-ink/75 transition-colors hover:border-forest/50 sm:text-sm"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setSuggestions([]);
              setOpen(false);
            }}
            aria-label="Clear search query"
            className="absolute top-1/2 right-2 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded-full text-secondary-ink hover:bg-muted"
          >
            <X className="size-3.5" />
          </button>
        )}
      </form>

      {open && suggestions.length > 0 && (
        <ul
          role="listbox"
          aria-label="Search suggestions"
          className="absolute top-full right-0 left-0 z-50 mt-1.5 max-h-72 overflow-y-auto rounded-2xl border border-border bg-white p-1.5 shadow-xl"
        >
          {suggestions.map((item, idx) => (
            <li key={`${item.href}-${idx}`}>
              <Link
                href={item.href}
                onClick={() => {
                  setOpen(false);
                  onNavigate?.();
                }}
                className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition-colors hover:bg-secondary/70"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-ink sm:text-sm">
                    {pickLocalizedText(locale, item.label, item.label_kn)}
                  </p>
                  {item.subtitle && (
                    <p className="truncate text-[11px] text-secondary-ink">{item.subtitle}</p>
                  )}
                </div>
                <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 text-[10px] font-semibold text-forest uppercase">
                  {item.entity_type}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
