"use client";

import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import bn from "@/locales/bn.json";
import en from "@/locales/en.json";

export type Lang = "bn" | "en";

const dictionaries: Record<Lang, Record<string, string>> = { bn, en };
const STORAGE_KEY = "krishi_lang";

interface I18nValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  fmtDate: (iso: string | Date) => string;
  fmtMoney: (amount: number | string) => string;
  fmtNum: (n: number, digits?: number) => string;
  /** Picks the Bangla or English name of a geo/crop record. */
  name: (item: { name?: string; nameEn?: string; bnName?: string; nameBn?: string }) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("bn");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "bn" || saved === "en") setLangState(saved);
    } catch {
      /* storage unavailable: keep default */
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo<I18nValue>(() => {
    const locale = lang === "bn" ? "bn-BD" : "en-GB";
    const dict = dictionaries[lang];
    return {
      lang,
      setLang,
      t: (key, vars) => {
        let text = dict[key] ?? dictionaries.en[key] ?? key;
        if (vars) for (const [k, v] of Object.entries(vars)) text = text.replaceAll(`{{${k}}}`, String(v));
        return text;
      },
      // Times are stored in UTC and always displayed in Asia/Dhaka.
      fmtDate: (iso) =>
        new Intl.DateTimeFormat(locale, { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)),
      fmtMoney: (amount) =>
        `৳${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(typeof amount === "string" ? Number(amount) : amount)}`,
      fmtNum: (n, digits = 2) => new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(n),
      name: (item) => (lang === "bn" ? (item.bnName ?? item.nameBn ?? item.name ?? item.nameEn ?? "") : (item.name ?? item.nameEn ?? item.bnName ?? item.nameBn ?? "")),
    };
  }, [lang, setLang]);

  return createElement(I18nContext.Provider, { value }, children);
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}
