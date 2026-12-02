import type { Locale } from "./copy";

export function readLocale(): Locale {
  return typeof document !== "undefined" &&
    document.cookie.split(";").some(cookie => cookie.trim() === "lex_locale=en") ? "en" : "pt-BR";
}
