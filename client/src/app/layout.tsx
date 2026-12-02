import type { Metadata, Viewport } from "next";
import { Inter, Noto_Sans_Bengali } from "next/font/google";
import type { ReactNode } from "react";
import { Providers } from "@/components/Providers";
import "./globals.css";

const bengali = Noto_Sans_Bengali({ subsets: ["bengali", "latin"], weight: ["400", "500", "700"], display: "swap", variable: "--font-bengali" });
const latin = Inter({ subsets: ["latin"], display: "swap", variable: "--font-latin" });

export const metadata: Metadata = {
  title: "Krishi Connect | কৃষি কানেক্ট",
  description: "Bangladesh agri marketplace: inputs, produce, prices and advice.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="bn" className={`${bengali.variable} ${latin.variable}`}>
      <body className="min-h-screen font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
