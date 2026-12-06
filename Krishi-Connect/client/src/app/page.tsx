"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n";

export default function Landing() {
  const { t } = useI18n();
  const cards = [
    { href: "/prices", title: t("landing.pricesTitle"), text: t("landing.pricesText") },
    { href: "/products", title: t("landing.inputsTitle"), text: t("landing.inputsText") },
    { href: "/listings", title: t("landing.produceTitle"), text: t("landing.produceText") },
    { href: "/advisor", title: t("landing.advisorTitle"), text: t("landing.advisorText") },
  ];
  return (
    <div>
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-900 via-brand-700 to-brand-600 px-5 py-10 text-white shadow-xl shadow-brand-900/20 sm:px-8 sm:py-14">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 animate-drift rounded-full bg-brand-500/30 blur-3xl" />
        <h1 className="relative animate-fade-up text-2xl font-bold sm:text-3xl md:text-4xl">{t("landing.headline")}</h1>
        <p className="relative mt-3 max-w-2xl animate-fade-up text-sm text-brand-100 [animation-delay:120ms] sm:text-base">{t("landing.sub")}</p>
        <div className="relative mt-6 flex animate-fade-up flex-wrap gap-3 [animation-delay:240ms]">
          <Link href="/login" className="btn btn-glow bg-white !text-brand-900 hover:!bg-brand-100">
            {t("nav.login")}
          </Link>
          <Link href="/prices" className="btn-secondary">
            {t("nav.prices")}
          </Link>
        </div>
      </section>
      <section className="stagger mt-6 grid gap-4 sm:grid-cols-2">
        {cards.map((c) => (
          <Link key={c.href} href={c.href} className="card card-interactive">
            <h2 className="font-semibold text-brand-700">{c.title}</h2>
            <p className="mt-1 text-sm text-gray-600">{c.text}</p>
          </Link>
        ))}
      </section>
      <p className="mt-6 text-center text-xs text-gray-500">{t("landing.farmerNote")}</p>
    </div>
  );
}
