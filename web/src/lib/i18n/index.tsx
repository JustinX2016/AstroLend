import { createContext, useContext, useState, type ReactNode } from "react";
import type { Locale, Translations } from "./types";
import { en } from "./en";
import { zh } from "./zh";
import { vi } from "./vi";
import { tr } from "./tr";

export type { Locale, Translations };

const DICTS: Record<Locale, Translations> = { en, zh, vi, tr };
const STORAGE_KEY = "astrolend:locale";

function detectInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY) as Locale | null;
    if (saved && saved in DICTS) return saved;
  } catch {
    // ignore
  }
  return "en";
}

interface I18nContextValue {
  locale: Locale;
  setLocale: (loc: Locale) => void;
  t: Translations;
  locales: Array<{ code: Locale; label: string }>;
}

const I18nCtx = createContext<I18nContextValue>({
  locale: "en",
  setLocale: () => {},
  t: en,
  locales: [],
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(detectInitialLocale);

  const setLocale = (loc: Locale) => {
    setLocaleState(loc);
    try {
      localStorage.setItem(STORAGE_KEY, loc);
    } catch {
      // ignore
    }
  };

  const locales: Array<{ code: Locale; label: string }> = [
    { code: "en", label: "EN" },
    { code: "zh", label: "中文" },
    { code: "vi", label: "VI" },
    { code: "tr", label: "TR" },
  ];

  return (
    <I18nCtx.Provider value={{ locale, setLocale, t: DICTS[locale], locales }}>
      {children}
    </I18nCtx.Provider>
  );
}

export function useI18n() {
  return useContext(I18nCtx);
}
