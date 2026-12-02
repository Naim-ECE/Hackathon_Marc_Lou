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
      <section className="rounded-2xl bg-brand-900 px-6 py-12 text-white">
        <h1 className="text-3xl font-bold md:text-4xl">{t("landing.headline")}</h1>
        <p className="mt-3 max-w-2xl text-brand-100">{t("landing.sub")}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/login" className="btn bg-white !text-brand-900 hover:!bg-brand-100">
            {t("nav.login")}
          </Link>
          <Link href="/prices" className="btn-secondary">
            {t("nav.prices")}
          </Link>
        </div>
      </section>
      <section className="mt-6 grid gap-4 sm:grid-cols-2">
        {cards.map((c) => (
          <Link key={c.href} href={c.href} className="card transition hover:border-brand-500">
            <h2 className="font-semibold text-brand-700">{c.title}</h2>
            <p className="mt-1 text-sm text-gray-600">{c.text}</p>
          </Link>
        ))}
      </section>
      <p className="mt-6 text-center text-xs text-gray-500">{t("landing.farmerNote")}</p>
    </div>
  );
}
