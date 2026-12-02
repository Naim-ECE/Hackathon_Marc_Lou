"use client";

import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";

export function Navbar() {
  const { t, lang, setLang } = useI18n();
  const { user, loading, signOut } = useAuth();
  const [open, setOpen] = useState(false);

  const links: { href: string; label: string }[] = [
    { href: "/prices", label: t("nav.prices") },
    { href: "/products", label: t("nav.products") },
    { href: "/listings", label: t("nav.listings") },
    { href: "/advisor", label: t("nav.advisor") },
  ];
  if (user) links.push({ href: "/orders", label: t("nav.orders") });
  if (user?.role === "VENDOR") links.push({ href: "/dashboard/vendor", label: t("nav.dashboard") });
  if (user?.role === "AGENT") links.push({ href: "/dashboard/agent", label: t("nav.dashboard") });
  if (user?.role === "DRIVER") links.push({ href: "/dashboard/driver", label: t("nav.dashboard") });
  if (user?.role === "ADMIN") links.push({ href: "/admin", label: t("nav.admin") });
  if (user && user.role === "BUYER") links.push({ href: "/pending-approval", label: t("nav.upgrade") });

  return (
    <header className="sticky top-0 z-[1000] border-b border-gray-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="text-lg font-bold text-brand-700">
          {t("app.name")}
        </Link>
        <button className="btn-secondary md:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu">
          ☰
        </button>
        <nav className={`${open ? "flex" : "hidden"} absolute left-0 top-full w-full flex-col gap-1 border-b bg-white p-4 md:static md:flex md:w-auto md:flex-row md:items-center md:border-0 md:p-0`}>
          {links.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-brand-50">
              {l.label}
            </Link>
          ))}
          <button className="btn-secondary" onClick={() => setLang(lang === "bn" ? "en" : "bn")} aria-label="Language">
            {lang === "bn" ? "English" : "বাংলা"}
          </button>
          {!loading &&
            (user ? (
              <button className="btn-secondary" onClick={() => void signOut()}>
                {t("nav.logout")}
              </button>
            ) : (
              <Link href="/login" className="btn" onClick={() => setOpen(false)}>
                {t("nav.login")}
              </Link>
            ))}
        </nav>
      </div>
    </header>
  );
}
