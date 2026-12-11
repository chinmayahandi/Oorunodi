"use client";

import React, { createContext, useContext, useMemo } from "react";

import type { LocaleCode } from "@/types/navigation";

interface LocaleContextValue {
  locale: LocaleCode;
  setLocale: (next: LocaleCode) => void;
  toggleLocale: () => void;
  t: (en: string, _kn?: string) => string;
}

const ENGLISH_VALUE: LocaleContextValue = {
  locale: "en",
  setLocale: () => undefined,
  toggleLocale: () => undefined,
  t: (en: string) => en,
};

const LocaleContext = createContext<LocaleContextValue>(ENGLISH_VALUE);

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const value = useMemo(() => ENGLISH_VALUE, []);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}
