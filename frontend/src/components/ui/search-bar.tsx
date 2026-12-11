"use client";

import * as React from "react";
import { Search, X } from "lucide-react";

import { cn } from "@/lib/utils";

export interface SearchBarProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange"> {
  value: string;
  onChange: (value: string) => void;
  onSearchSubmit?: (value: string) => void;
}

export function SearchBar({
  value,
  onChange,
  onSearchSubmit,
  placeholder = "Search destinations, districts, or local services...",
  className,
  ...props
}: SearchBarProps) {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchSubmit?.(value);
  };

  return (
    <form onSubmit={handleSubmit} className={cn("relative w-full", className)} role="search">
      <Search
        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-secondary-ink"
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="flex h-10 w-full rounded-xl border border-input bg-white py-2 pr-9 pl-10 text-sm text-ink placeholder:text-secondary-ink/75 transition-colors hover:border-forest/50"
        {...props}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute top-1/2 right-2.5 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-secondary-ink hover:bg-muted hover:text-ink"
        >
          <X className="size-3.5" />
        </button>
      )}
    </form>
  );
}
