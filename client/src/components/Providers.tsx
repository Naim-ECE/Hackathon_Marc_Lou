"use client";

import type { ReactNode } from "react";
import { AuthProvider } from "@/lib/auth-context";
import { I18nProvider } from "@/lib/i18n";
import { Banners } from "./Banners";
import { Navbar } from "./Navbar";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <I18nProvider>
      <AuthProvider>
        <Navbar />
        <Banners />
        <main className="mx-auto w-full max-w-6xl px-4 py-6">{children}</main>
      </AuthProvider>
    </I18nProvider>
  );
}
