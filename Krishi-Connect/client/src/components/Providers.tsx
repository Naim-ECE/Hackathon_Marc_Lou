"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AuthProvider } from "@/lib/auth-context";
import { I18nProvider } from "@/lib/i18n";
import { AiButton } from "./AiButton";
import { Banners } from "./Banners";
import { Navbar } from "./Navbar";

export function Providers({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <I18nProvider>
      <AuthProvider>
        <Navbar />
        <Banners />
        <main key={pathname} className="mx-auto w-full max-w-6xl animate-fade-up px-3 py-4 sm:px-4 sm:py-6">
          {children}
        </main>
        <AiButton />
      </AuthProvider>
    </I18nProvider>
  );
}
