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
  ];
  if (user) links.push({ href: "/orders", label: t("nav.orders") });
  if (user?.role === "VENDOR") links.push({ href: "/dashboard/vendor", label: t("nav.dashboard") });
  if (user?.role === "AGENT") links.push({ href: "/dashboard/agent", label: t("nav.dashboard") });
  if (user?.role === "DRIVER") links.push({ href: "/dashboard/driver", label: t("nav.dashboard") });
  if (user?.role === "ADMIN") links.push({ href: "/admin", label: t("nav.admin") });
  if (user && user.role === "BUYER") links.push({ href: "/pending-approval", label: t("nav.upgrade") });

  return (
    <header className="sticky top-0 z-[1000] border-b border-gray-200 bg-white/90 shadow-sm backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-3 py-2.5 sm:px-4">
        <Link href="/" className="text-lg font-bold text-brand-700 transition-all duration-200 hover:text-brand-600 hover:drop-shadow-[0_0_8px_rgba(34,165,89,0.45)] active:scale-95">
          {t("app.name")}
        </Link>
        <button className="btn-secondary lg:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open}>
          {open ? "✕" : "☰"}
        </button>
        <nav className={`${open ? "flex animate-slide-down" : "hidden"} absolute left-0 top-full max-h-[80vh] w-full flex-col gap-1 overflow-y-auto border-b bg-white p-4 shadow-lg lg:static lg:flex lg:max-h-none lg:w-auto lg:flex-row lg:items-center lg:overflow-visible lg:border-0 lg:p-0 lg:shadow-none`}>
          {links.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="nav-link">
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
