"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { readLocale } from "./preferences";
import { translate, type CopyKey, type Locale } from "./copy";

type LocaleContextValue = {
  locale: Locale;
  setLocale: (value: Locale) => void;
  t: (key: CopyKey, values?: Record<string, string | number>) => string;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({children}: {children: ReactNode}) {
  const [locale, updateLocale] = useState<Locale>("pt-BR");

  useEffect(() => {
    // Restore the browser preference after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    updateLocale(readLocale());
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  function setLocale(value: Locale) {
    // Cookies are scoped to the host, so this preference also survives
    // the loopback port changing between desktop sessions.
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `lex_locale=${value}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    updateLocale(value);
  }

  return <LocaleContext.Provider value={{locale, setLocale, t: (key, values) => translate(locale, key, values)}}>
    {children}
  </LocaleContext.Provider>;
}

export function useLocale() {
  const value = useContext(LocaleContext);
  if (!value) throw new Error("LocaleProvider is missing.");
  return value;
}
