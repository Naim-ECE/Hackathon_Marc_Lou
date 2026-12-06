"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n";

/** Floating AI advisor button, fixed to the bottom-right corner on every page. */
export function AiButton() {
  const { t } = useI18n();
  const pathname = usePathname();
  if (pathname.startsWith("/advisor")) return null;

  return (
    <Link
      href="/advisor"
      aria-label={t("ai.open")}
      title={t("ai.open")}
      className="group fixed right-4 z-[900] flex h-14 w-14 animate-fade-up items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-700/40 transition-all duration-300 ease-out [animation-delay:600ms] hover:scale-110 hover:shadow-xl hover:shadow-brand-500/50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/40 active:scale-95 sm:right-6 bottom-[max(1rem,env(safe-area-inset-bottom))] sm:bottom-[max(1.5rem,env(safe-area-inset-bottom))]"
    >
      <span className="absolute inset-0 animate-glow rounded-full" aria-hidden />
      <svg viewBox="0 0 24 24" className="relative h-7 w-7 transition-transform duration-500 ease-out group-hover:rotate-12" fill="currentColor" aria-hidden>
        <path d="M11 2.5 12.9 8.1 18.5 10 12.9 11.9 11 17.5 9.1 11.9 3.5 10 9.1 8.1 11 2.5Z" />
        <path d="M18.5 14 19.4 16.6 22 17.5 19.4 18.4 18.5 21 17.6 18.4 15 17.5 17.6 16.6 18.5 14Z" />
        <path d="M5.5 15 6.2 16.8 8 17.5 6.2 18.2 5.5 20 4.8 18.2 3 17.5 4.8 16.8 5.5 15Z" />
      </svg>
      <span className="pointer-events-none absolute right-16 hidden whitespace-nowrap rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 sm:block">
        {t("ai.open")}
      </span>
    </Link>
  );
}
